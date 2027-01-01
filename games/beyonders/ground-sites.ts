// Landing pads, wrecks, ruins, camps, outposts and the one wonder of every planet.
import type { PlanetId } from './data'
import { banner, furnish, speederPark, styles } from './ground-build'
import { barrels, colors, crates, lampPost, rail, room, stairs, type Fin, type Kit } from './ground-kit'
import type { Mark } from './ground-shape'

type R = () => number
type Draw = (k: Kit, r: R, m: Mark) => void
const metal: Fin = { metal: 0.7, rough: 0.4 },
  stone: Fin = { rough: 0.92, bevel: 0.12 }
const egg = (
  k: Kit,
  x: number,
  y: number,
  z: number,
  id: string,
  label: string,
  text: string,
  kind: 'egg' | 'lore' | 'secret' = 'egg',
) => k.spot(kind, x, y, z, { id, label, text, r: 2.8 })
const relic = (k: Kit, x: number, y: number, z: number, id: string) => {
  k.spot('relic', x, y, z, { id: 'relic:' + id, label: 'Take the relic', r: 2.4, n: +id.split(':')[1] })
  k.tube(colors.dark, x, y + 0.1, z, 0.7, 0.2, 0.7, metal).lamp(x, y + 1.2, z, 0x7fd6ff, 0.8)
}
export function padSite(k: Kit, id: PlanetId) {
  const s = styles[id],
    q = s.skin
  k.tube(q.wall2, 0, 0.1, 0, 36, 0.5, 36, { rough: 0.8, solid: true, sides: 40 }).tube(
    0x7b858c,
    0,
    0.37,
    0,
    31,
    0.05,
    31,
    { rough: 0.85, sides: 40 },
  )
  k.ring(s.lamp, 0, 0.4, 0, 13.5, 0.09, { glow: 2.2, rot: [Math.PI / 2, 0, 0] }).ring(
    0xe8eef2,
    0,
    0.4,
    0,
    9,
    0.16,
    { rough: 0.8, rot: [Math.PI / 2, 0, 0] },
  )
  for (let i = 0; i < 12; i++)
    k.at(0, 0, 0, (i / 12) * 6.283, () =>
      k
        .box(s.lamp, 0, 0.42, -16.4, 0.5, 0.1, 0.16, { glow: 3 })
        .box(i % 2 ? 0xd9a441 : colors.dark, 0, 0.38, -14.8, 1.9, 0.04, 0.7, { rough: 0.8 }),
    )
  // Painted lanes, plates and scorch marks.
  k.fine(() => {
    for (let i = 0; i < 24; i++)
      k.at(0, 0, 0, (i / 24) * 6.283, () => {
        k.box(0x3c444b, 0, 0.4, -11.2, 0.07, 0.02, 4.2, { rough: 0.9 })
        if (i % 3 === 0) k.box(0xe8eef2, 0, 0.405, -7.4, 0.28, 0.02, 2, { rough: 0.8 })
        if (i % 6 === 3) k.box(s.lamp, 0, 0.41, -5.6, 0.2, 0.04, 0.2, { glow: 2.4 })
        if (i % 4 === 2)
          k.box(0x2c3237, 0, 0.41, -11.4, 1.5, 0.04, 1.1, metal).box(
            0x6d777f,
            0,
            0.43,
            -11.4,
            1.2,
            0.03,
            0.8,
            metal,
          )
      })
    for (let i = 0; i < 3; i++)
      for (const a of [-1, 1])
        k.box(0xd9a441, a * 0.56, 0.41, -1.6 + i * 1.5, 1.5, 0.02, 0.34, {
          rough: 0.8,
          rot: [0, a * -0.6, 0],
        })
    k.tube(0x636c73, 0, 0.395, 0, 10.4, 0.02, 10.4, { rough: 0.95, sides: 32 })
  })
  k.spot('pad', 0, 0.36, 0, { id: 'pad', label: 'Beam up to your ship', r: 6 })
  for (const a of [-1, 1])
    k.at(a * 19.5, 0, 7, a * 0.3, () => {
      k.box(q.wall, 0, 2.2, 0, 4.4, 4.4, 6, { ...q.fin, solid: true, bevel: 0.15 })
        .box(q.trim, 0, 4.5, 0, 4.9, 0.3, 6.5, { rough: 0.5 })
        .box(q.glow, 0, 2.9, -3.03, 2.8, 0.9, 0.1, { glow: 1.3 })
        .tube(colors.steel, 1.2, 7, 1.5, 0.16, 5, 0.16, metal)
    })
  k.at(-20.5, 0, -8, 1.2, () => speederPark(k, s, 'bike', 2))
  k.at(20.5, 0, -8, -1.2, () =>
    speederPark(k, s, id === 'nerith' ? 'skimmer' : 'speeder', id === 'nerith' ? 2 : 1),
  )
  k.post('guard', 7, -18.5, 0).post('guard', -7, -18.5, 0).post('folk', 15.6, 11, 1)
  banner(k, 10, -18.8, 6)
  banner(k, -10, -18.8, 6)
  crates(k, 14.5, 15, 5, () => 0.4)
  barrels(k, -17, 14, 5, q.trim)
  for (const a of [1, 2.4, 4, 5.3]) lampPost(k, -Math.sin(a) * 21, -Math.cos(a) * 21, s.lamp)
}
// A capital ship that came down hard. The spine is a walkable hall with torn sides.
type Hulk = {
  plate: number
  plate2: number
  stripe: number
  len: number
  text: [string, string, string]
  pid: string
  n: number
  style: 'wedge' | 'spine' | 'box'
}
function wreck(k: Kit, r: R, o: Hulk) {
  const L = o.len,
    W = 15,
    H = 9.5,
    f: Fin = { rough: 0.6, metal: 0.35, bevel: 0.08 }
  // Floor, ribs and leaning walls with gaps to slip through.
  k.box(0x2f3439, 0, 0.1, 0, W - 1, 0.5, L, { ...metal, solid: true })
  for (let i = 0; i <= 12; i++) {
    const z = (i / 12 - 0.5) * L,
      cut = r() < 0.25 ? 0.6 : 1
    for (const a of [-1, 1])
      k.curve(
        colors.dark,
        [
          [a * W * 0.5, -1, z],
          [a * W * 0.56, H * 0.45, z],
          [a * W * 0.42, H * 0.86 * cut, z],
          [a * W * 0.1, H * cut, z],
        ],
        [0.55, 0.5, 0.4, 0.3],
        { ...metal, seg: 6 },
      )
    for (const a of [-1, 1]) k.block(a * W * 0.53, z, -1, H * 0.6, { r: 0.6 })
  }
  for (let i = 0; i < 12; i++) {
    const z = ((i + 0.5) / 12 - 0.5) * L,
      seg = L / 12 - 0.7
    for (const a of [-1, 1]) {
      const open = (i * 7 + (a > 0 ? 3 : 0)) % 5 === 1
      if (open) {
        k.box(o.plate2, a * W * 0.55, 0.6, z, 0.5, 1.6, seg, { ...f, rot: [0, 0, a * -0.1] })
        k.tilt(a * (W * 0.5 + 4), 0.2, z, 0.1, r() * 2, a * 0.5, () =>
          k.box(o.plate, 0, 0, 0, 4.5, 0.3, seg, f),
        )
        continue
      }
      k.box(o.plate, a * W * 0.56, H * 0.25, z, 0.55, H * 0.62, seg, { ...f, rot: [0, 0, a * -0.06] }).block(
        a * W * 0.55,
        z,
        -1,
        H * 0.56,
        { w: 0.9, d: seg + 0.8 },
      )
      k.box(o.plate, a * W * 0.46, H * 0.71, z, 0.5, H * 0.42, seg, { ...f, rot: [0, 0, a * 0.62] })
      if (i % 3 === 0)
        k.box(o.stripe, a * W * 0.585, H * 0.35, z, 0.56, 0.8, seg, { ...f, rot: [0, 0, a * -0.06] })
      k.fine(() => {
        k.box(colors.dark, a * W * 0.5, 1.2, z, 0.5, 1.9, seg * 0.7, metal).box(
          i % 4 ? 0x2a4a55 : 0xff5a35,
          a * W * 0.48,
          1.5,
          z,
          0.3,
          0.3,
          seg * 0.4,
          { glow: i % 4 ? 0.8 : 2 },
        )
        k.curve(
          colors.black,
          [
            [a * W * 0.4, H * 0.8, z - 1],
            [a * W * 0.34, H * 0.5, z],
            [a * W * 0.38, H * 0.3, z + 1.4],
          ],
          [0.07, 0.07],
          { rough: 0.8, seg: 5 },
        )
      })
    }
    if (i % 3 !== 1)
      k.box(o.plate2, (r() - 0.5) * 2, H * 0.98, z, W * 0.5, 0.45, seg, {
        ...f,
        rot: [0, 0, (r() - 0.5) * 0.14],
      })
    if (i % 3 === 0) crates(k, (r() - 0.5) * 7, z, 3, r)
  }
  // Nose, engines and broken wings around the hall.
  const nose = -L / 2
  if (o.style === 'wedge') {
    for (const a of [-1, 1]) {
      k.tilt(a * 13, 2.2, 2, 0, a * 0.2, a * -0.2, () =>
        k
          .box(o.plate, 0, 0, 0, 11, 2.4, L * 0.72, f)
          .box(o.plate2, a * 2, 1.5, L * 0.1, 6, 1.2, L * 0.4, f)
          .box(o.stripe, a * 5.3, 0.3, 0, 0.6, 1, L * 0.7, f),
      )
      for (let i = 0; i < 4; i++)
        k.block(a * (11.5 + i * 0.6), (i - 1.5) * L * 0.16 + 2, -1, 3.2 - i * 0.1, {
          w: 11,
          d: L * 0.17,
          yaw: a * 0.2,
        })
    }
    k.tilt(2, 9.8, L * 0.3, -0.06, 0.1, 0.16, () => {
      k.box(o.plate, 0, 2, 0, 8, 7, 12, f)
        .box(o.plate2, 0, 7.4, 0, 20, 4, 7, f)
        .box(0x10161c, 0, 7.8, -3.6, 18, 1, 0.3, { rough: 0.15, metal: 0.4 })
        .box(o.stripe, 0, 5.3, 0, 20.4, 0.7, 7.3, f)
      for (const a of [-1, 1]) k.ball(o.plate, a * 7, 11, 0, 3.6, 3.6, 3.6, f)
    })
  } else if (o.style === 'spine') {
    for (let i = 0; i < 7; i++) {
      const z = (i / 6 - 0.5) * L * 0.9
      for (const a of [-1, 1])
        k.curve(
          o.plate,
          [
            [a * 7, 3, z],
            [a * 14, 8 - i * 0.4, z + 3],
            [a * (19 - i), -1, z + 7],
          ],
          [1.4, 1, 0.3],
          { ...f, flat: 0.4, seg: 7 },
        ).block(a * (17 - i * 0.8), z + 6, -1, 3, { r: 1.2 })
    }
    k.curve(
      o.plate2,
      [
        [0, H + 1, -L / 2],
        [0, H + 4, 0],
        [0, H + 1, L / 2],
      ],
      [1.6, 3, 1.6],
      { ...f, flat: 0.5 },
    )
  } else
    for (const a of [-1, 1])
      k.tilt(a * 11, 3, L * 0.1, 0, 0.1 * a, a * 0.16, () =>
        k
          .tube(o.plate2, 0, 0, 0, 7, L * 0.55, 7, { ...f, rot: [Math.PI / 2, 0, 0], sides: 18 })
          .tube(o.stripe, 0, 0, -L * 0.1, 7.2, 2, 7.2, { ...f, rot: [Math.PI / 2, 0, 0], sides: 18 }),
      ).block(a * 11, L * 0.1, -1, 6, { w: 6, d: L * 0.55, yaw: a * 0.1 })
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 8.5
    k.tilt(x, 4, L / 2 + 5, Math.PI / 2 + (r() - 0.5) * 0.2, 0, 0, () =>
      k
        .tube(colors.dark, 0, 0, 0, 7, 9, 7, { ...metal, top: 0.38, sides: 20 })
        .tube(0x1a0f0a, 0, 4.6, 0, 5, 0.4, 5, { rough: 1, sides: 20 })
        .ring(colors.steel, 0, 4.4, 0, 2.8, 0.25, { ...metal, rot: [Math.PI / 2, 0, 0] }),
    )
    if (i !== 1) k.block(x, L / 2 + 5, -1, 7, { w: 6, d: 9 })
  }
  k.tilt(0, 2, nose - 10, -0.1, 0.1, 0.08, () =>
    k
      .tube(o.plate, 0, 0, 0, 17, 18, 9, { ...f, rot: [-Math.PI / 2, 0, 0], top: 0.16, sides: 8 })
      .tube(o.stripe, 0, 0, 4, 15.5, 1.6, 8.4, { ...f, rot: [-Math.PI / 2, 0, 0], sides: 8 }),
  )
  for (const a of [-1, 1]) k.block(a * 5.5, nose - 7, -1, 5, { w: 6, d: 12, yaw: a * -0.3 })
  // Debris field and a captain's chair.
  for (let i = 0; i < 16; i++) {
    const a = r() * 6.28,
      d = 24 + r() * 34,
      x = Math.cos(a) * d,
      z = Math.sin(a) * d * 1.1,
      s = 1 + r() * 2.4
    k.tilt(x, k.ground(x, z) + 0.2, z, r() * 0.8, r() * 6, r() * 0.8, () =>
      k.box([o.plate, o.plate2, colors.dark][i % 3], 0, 0, 0, s * 2, 0.35, s * 1.3, f),
    )
    if (s > 2) k.block(x, z, k.ground(x, z) - 1, k.ground(x, z) + 1, { r: s * 0.7 })
  }
  k.box(colors.dark, 0, 0.6, nose + 5, 2, 0.5, 2, { ...metal, solid: true })
    .box(0x4a2f28, 0, 1.3, nose + 5.4, 1.1, 1.2, 0.3, { rough: 0.7 })
    .box(0x4a2f28, 0, 0.95, nose + 4.9, 1.1, 0.2, 1, { rough: 0.7 })
  k.lamp(0, 5, 0, 0xff6a40, 1.4).lamp(0, 4, nose + 9, 0x7fd6ff)
  egg(k, 0, 0.35, nose + 7.6, 'lore:' + o.pid, o.text[0], o.text[1], 'lore')
  relic(k, 0, 0.35, L / 2 - 4, o.pid + ':' + o.n)
  for (const [x, z] of [
    [4, -L * 0.2],
    [-4, L * 0.1],
    [3, L * 0.3],
    [20, -L * 0.3],
    [-21, L * 0.2],
    [0, -L * 0.34],
  ])
    k.post('post', x, z, r() * 6)
}
function column(k: Kit, x: number, z: number, h: number, c: number, c2: number, broken = false, w = 1.8) {
  const y = k.ground(x, z)
  k.box(c2, x, y + 0.3, z, w * 1.6, 1, w * 1.6, { ...stone, solid: true }).tube(c, x, y + h / 2, z, w, h, w, {
    ...stone,
    top: 0.44,
    solid: true,
    sides: 12,
  })
  k.fine(() => {
    for (let i = 1; i < h / 2.4; i++)
      k.tube(c2, x, y + i * 2.4, z, w * 1.04, 0.1, w * 1.04, { ...stone, sides: 12 })
  })
  if (broken)
    k.tilt(x + 2.5, y + 0.6, z + 1, 1.5, r0(x, z), 0, () =>
      k.tube(c, 0, 0, 0, w, h * 0.4, w, { ...stone, sides: 12 }),
    )
  else k.box(c2, x, y + h + 0.3, z, w * 1.5, 0.7, w * 1.5, stone)
}
const r0 = (x: number, z: number) => Math.abs(Math.sin(x * 12.9 + z * 78.2) * 6)
function tent(k: Kit, c: number, c2: number) {
  k.curve(
    c,
    [
      [-2.6, 0, 0],
      [-1.3, 1.7, 0],
      [0, 2.5, 0],
      [1.3, 1.7, 0],
      [2.6, 0, 0],
    ],
    [0.1, 0.1],
    { rough: 0.9, seg: 5 },
  )
  for (const a of [-1, 1]) {
    k.box(c, a * 1.3, 1.25, 0, 3.55, 0.09, 4.2, { rough: 0.95, rot: [0, 0, -a * 0.77] }).block(
      a * 1.9,
      0.2,
      0,
      1.3,
      { w: 1, d: 4 },
    )
    k.box(c2, a * 1.3, 1.31, 0, 3.6, 0.06, 0.6, { rough: 0.95, rot: [0, 0, -a * 0.77] })
    k.limb(colors.wood, [a * 0.1, 0, a * 2.2], [-a * 0.1, 2.7, a * 2.2], 0.06, 0.06, {
      rough: 0.9,
      plain: true,
    })
  }
  k.box(0x6a5a48, 0, 0.1, 0.3, 1.5, 0.16, 2.6, { rough: 1 })
}
function fire(k: Kit, x = 0, z = 0, c = 0xff8a35) {
  const y = k.ground(x, z)
  for (let i = 0; i < 8; i++)
    k.ball(
      0x5a544e,
      x + Math.cos(i * 0.785) * 0.9,
      y + 0.12,
      z + Math.sin(i * 0.785) * 0.9,
      0.45,
      0.34,
      0.4,
      { rough: 1 },
    )
  for (let i = 0; i < 4; i++)
    k.limb(
      0x3a2a20,
      [x + Math.cos(i * 1.57) * 0.6, y + 0.08, z + Math.sin(i * 1.57) * 0.6],
      [x, y + 0.55, z],
      0.09,
      0.07,
      { rough: 1, plain: true },
    )
  for (let i = 0; i < 4; i++)
    k.cone(
      i % 2 ? 0xffc04a : c,
      x + Math.cos(i * 2) * 0.16,
      y + 0.55 + i * 0.1,
      z + Math.sin(i * 2) * 0.16,
      0.34,
      0.9 - i * 0.1,
      0.34,
      { glow: 3.4, sides: 6 },
    )
  k.lamp(x, y + 1.2, z, c, 1.6)
}
function camp(k: Kit, r: R, id: PlanetId, lines: [string, string, string], prisoners = true) {
  const s = styles[id]
  fire(k)
  for (let i = 0; i < 5; i++) {
    const a = i * 1.2 + 0.5,
      x = -Math.sin(a) * 11,
      z = -Math.cos(a) * 11
    k.at(x, k.ground(x, z), z, a + Math.PI, () => tent(k, s.cloth[i % s.cloth.length], 0x3a3530))
    k.post('post', -Math.sin(a + 0.4) * 5, -Math.cos(a + 0.4) * 5, a + 3)
  }
  crates(k, 4, -6, 5, r)
  barrels(k, -7, 4, 5, colors.rust)
  k.at(15, k.ground(15, -3), -3, 0.4, () => {
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        k.limb(colors.wood, [a * 1.8, 0, b * 1.8], [a * 1.2, 7, b * 1.2], 0.16, 0.13, { rough: 0.9 }).block(
          a * 1.7,
          b * 1.7,
          0,
          6,
          { r: 0.25 },
        )
    k.box(colors.wood, 0, 6, 0, 3.6, 0.25, 3.6, { rough: 0.9, solid: true }).box(
      s.cloth[0],
      0,
      8.4,
      0,
      4,
      0.1,
      4,
      { rough: 0.9, rot: [0.1, 0, 0] },
    )
    for (let i = 0; i < 9; i++)
      k.box(colors.wood, 0, 0.6 + i * 0.62, -1.75 + i * 0.03, 1, 0.1, 0.12, { rough: 0.9 })
  })
  if (prisoners)
    k.at(-15, k.ground(-15, -5), -5, 0.8, () =>
      k
        .box(colors.dark, 0, 1.3, 0, 2.6, 0.12, 2.6, metal)
        .limb(colors.steel, [0, 1.3, 0], [0, 2.5, 0], 0.08, 0.3, metal)
        .block(0, 0, 0, 1.3, { r: 1.2 })
        .spot('patient', 0, 0, -2, { label: 'Help the prisoner' }),
    )
  egg(k, 1.8, k.ground(1.8, 2.4), 2.4, 'egg:' + lines[0], lines[1], lines[2])
  for (let i = 0; i < 4; i++)
    lampPost(k, Math.cos(i * 1.57 + 0.5) * 17, Math.sin(i * 1.57 + 0.5) * 17, s.lamp, colors.wood, 2.6)
  k.post('post', 18, 2, 1).post('post', -12, -11, 0)
}
function hutLab(k: Kit, r: R, id: PlanetId, w = 11, d = 9) {
  const s = styles[id]
  room(k, w, d, 3.6, s.skin, [{ side: 0 }])
  furnish(k, 'lab', w - 0.8, d - 0.8, s, r)
  k.tube(colors.steel, w * 0.3, 7, d * 0.2, 0.22, 7, 0.22, metal).ball(
    colors.red,
    w * 0.3,
    10.6,
    d * 0.2,
    0.4,
    0.4,
    0.4,
    { glow: 4 },
  )
  k.tilt(-w * 0.22, 5.2, 0, 0.9, 0.5, 0, () =>
    k
      .dome(s.skin.wall, 0, 0, 0, 4.4, -1.8, 4.4, { rough: 0.5 })
      .limb(colors.steel, [0, 0, 0], [0, 1.4, 0], 0.08, 0.05, metal),
  )
}

// ---- One table per planet: site id to builder ----
export const sites: Record<PlanetId, Record<string, Draw>> = {
  solace: {
    wardens(k) {
      // Two stone guardians cross their blades over the river.
      const c = 0xd6cdb9,
        c2 = 0xb3a78f,
        gold = 0xc9a14a
      for (const a of [-1, 1])
        k.at(a * 40, 2, 0, a * (Math.PI / 2), () => {
          k.box(c2, 0, 0, 0, 26, 12, 26, { ...stone, solid: true }).box(c, 0, 6.5, 0, 22, 1.4, 22, {
            ...stone,
            solid: true,
          })
          for (let i = 0; i < 4; i++) k.box(gold, 0, 4.4, -13.05, 14 - i * 3, 0.3, 0.1, metal)
          // Robe, folds, belt, chest, arms, head.
          k.tube(c, 0, 20, 0, 15, 27, 12, { ...stone, top: 0.33, solid: true, sides: 20 })
          for (let i = 0; i < 14; i++) {
            const t = (i / 14) * 6.283
            k.curve(
              i % 2 ? c2 : c,
              [
                [Math.cos(t) * 7.6, 7, Math.sin(t) * 6.2],
                [Math.cos(t) * 6.3, 20, Math.sin(t) * 5.1],
                [Math.cos(t) * 4.4, 34, Math.sin(t) * 3.6],
              ],
              [1.25, 0.9, 0.55],
              { ...stone, seg: 6 },
            )
          }
          k.tube(gold, 0, 34, 0, 10.4, 1.5, 8.6, { metal: 0.7, rough: 0.45, sides: 20 })
            .tube(c, 0, 41, 0, 10, 14, 7.6, { ...stone, top: 0.66, sides: 20 })
            .ball(c, 0, 48.5, 0, 14.5, 6, 8, stone)
          k.ball(c, 0, 57, -0.6, 6.4, 8.4, 7, stone)
            .dome(c2, 0, 57.4, 0, 8.4, 11, 8.6, stone)
            .box(c2, 0, 57, -3.9, 0.9, 2.4, 1, stone)
            .box(c2, 0, 58.6, -3.9, 4.6, 0.6, 0.8, stone)
          k.curve(
            c2,
            [
              [-3.6, 59, 1],
              [-4.4, 53, 1],
              [-5.6, 48, 2],
            ],
            [1.6, 1.4, 2],
            stone,
          ).curve(
            c2,
            [
              [3.6, 59, 1],
              [4.4, 53, 1],
              [5.6, 48, 2],
            ],
            [1.6, 1.4, 2],
            stone,
          )
          k.limb(c, [-6.6, 48, 0], [-7.4, 39, -4], 2.5, 2, stone).limb(
            c,
            [-7.4, 39, -4],
            [-1, 41.5, -9],
            2,
            1.4,
            stone,
          )
          k.limb(c, [6.6, 48, 0], [7.6, 40, -4], 2.5, 2, stone).limb(
            c,
            [7.6, 40, -4],
            [1, 42, -9],
            2,
            1.4,
            stone,
          )
          k.limb(gold, [0, 38, -8.5], [0, 44.5, -11], 0.8, 0.8, metal).ring(
            gold,
            0,
            45.2,
            -11.2,
            1.6,
            0.35,
            metal,
          )
          k.limb(0xbfe0ff, [0, 45.5, -11.4], [0, 68, -41.5], 0.85, 0.5, { glow: 0.9, rough: 0.3 })
        })
      const y = k.ground(-64, 12)
      k.at(-64, y, 12, Math.PI / 2, () =>
        k
          .box(c2, 0, 0.7, 0, 3, 1.8, 0.7, { ...stone, solid: true })
          .box(gold, 0, 1, -0.38, 2.4, 0.9, 0.05, metal),
      )
      egg(
        k,
        -61.5,
        k.ground(-61.5, 12),
        12,
        'lore:wardens',
        'Read the plaque',
        '"Two sisters swore to guard the river until the sea ran dry." Someone scratched below: the left one blinks.',
        'lore',
      )
      relic(k, -40, 9.3, 9.6, 'solace:0')
      const base = k.ground(-40, 29)
      k.at(-40, base, 11 + Math.ceil((9.2 - base) / 0.36) * 0.62, 0, () =>
        stairs(k, 0, 0, 5, 9.2 - base, c, { base: -6 }),
      )
      egg(
        k,
        56,
        k.ground(56, 0),
        0,
        'secret:toe',
        'Knock on the heel',
        'Knock, knock. From deep inside the stone, something knocks back. Twice.',
        'secret',
      )
    },
    hours(k, r) {
      const c = 0xd9d0bb,
        c2 = 0xb5a98d
      k.tube(c2, 0, 0.2, 0, 58, 0.7, 58, { ...stone, solid: true, sides: 48 }).tube(
        c,
        0,
        0.7,
        0,
        50,
        0.5,
        50,
        { ...stone, solid: true, sides: 48 },
      )
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * 6.283
        column(k, Math.sin(a) * 26.5, Math.cos(a) * 26.5, i % 5 === 2 ? 5 : 10 + (i % 3), c, c2, i % 5 === 2)
        k.at(0, 0, 0, a, () => k.box(0xc9a14a, 0, 0.98, -20, 0.5, 0.08, i % 3 ? 2 : 4, metal))
      }
      for (let i = 0; i < 12; i++)
        if (i % 5 !== 2 && (i + 1) % 5 !== 2 && i % 4) {
          const a = ((i + 0.5) / 12) * 6.283
          k.box(c, Math.sin(a) * 25.6, 12.2, Math.cos(a) * 25.6, 13.6, 1.3, 2.2, { ...stone, rot: [0, a, 0] })
        }
      // The gnomon: a leaning blade whose shadow tells the hour.
      k.limb(c, [0, 0.6, 4], [0, 15, -9], 1.5, 0.3, { ...stone, sides: 4 })
        .limb(0xc9a14a, [0, 15, -9], [0, 16.4, -10.2], 0.32, 0.02, metal)
        .block(0, 3, 0, 5, { w: 2, d: 5 })
      k.at(-18, 0.9, -12, 0.9, () =>
        room(
          k,
          8,
          7,
          4,
          { wall: c, wall2: c2, trim: c2, roof: c2, floor: c2, glow: 0x9fd8ff },
          [{ side: 0, w: 3.4 }],
          { windows: false, t: 0.7 },
        ),
      )
      egg(
        k,
        3.4,
        0.95,
        0,
        'egg:hours',
        'Stand in the thirteenth hour',
        'The shadow skips a beat. For one second every bird on Solace flies backwards. Nobody else saw it.',
      )
      relic(k, -18, 1, -11.4, 'solace:1')
      for (let i = 0; i < 6; i++) k.post('post', Math.sin(i) * 14, Math.cos(i) * 14, i)
      crates(k, 15, 14, 3, r)
    },
    mercy: (k, r) =>
      wreck(k, r, {
        plate: 0xd5dade,
        plate2: 0xa9b2ba,
        stripe: 0x9a2f2a,
        len: 92,
        style: 'wedge',
        pid: 'solace',
        n: 2,
        text: [
          "Play the captain's log",
          'Day 9. We carried medicine, not guns. They shot us down anyway. If you find the cargo, please finish the delivery.',
          '',
        ],
      }),
    signal(k, r) {
      k.at(0, 0, 0, 0.4, () => hutLab(k, r, 'solace'))
      for (let i = 0; i < 3; i++)
        k.at([-16, 15, 2][i], k.ground([-16, 15, 2][i], [-6, 4, 18][i]), [-6, 4, 18][i], i * 2, () => {
          k.tube(0xe6e2d8, 0, 3, 0, 1.6, 7, 1.6, { rough: 0.6, solid: true, top: 0.3 })
          k.tilt(0, 7.4, 0, 0.75, 0, 0, () =>
            k
              .dome(0xefeae0, 0, 2, 0, 11, -3.4, 11, { rough: 0.5 })
              .limb(colors.steel, [0, -1, 0], [0, 4.5, 0], 0.14, 0.08, metal)
              .ball(0xffd9a0, 0, 4.6, 0, 0.5, 0.5, 0.5, { glow: 3 }),
          )
        })
      egg(
        k,
        6,
        0,
        -8,
        'egg:signal',
        'Listen to the dish',
        'Static. Then a child counting down from ten in a language nobody has spoken for a thousand years. It stops at one.',
      )
      for (let i = 0; i < 5; i++) k.post('post', Math.cos(i * 1.3) * 12, Math.sin(i * 1.3) * 12, i)
    },
    poachers: (k, r) =>
      camp(k, r, 'solace', [
        'stew',
        'Taste the stew',
        'It is mostly pepper. A note on the pot says: "If you can read this, you are not Garrick, and Garrick owes me a spoon."',
      ]),
    flats(k) {
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7,
          x = Math.cos(a) * (22 + (i % 3) * 8),
          z = Math.sin(a) * (22 + (i % 4) * 7)
        k.tilt(x, k.ground(x, z) + 1.6, z, 0.1, a, (i % 3) * 0.1, () =>
          k.box(0xa79c86, 0, 0, 0, 2.2, 5.4 + (i % 3) * 1.6, 1.3, stone),
        )
        k.block(x, z, k.ground(x, z) - 1, k.ground(x, z) + 4, { r: 1.1 })
      }
      egg(
        k,
        0,
        k.ground(0, 0),
        0,
        'egg:flats',
        'Hum to the herd',
        'The nearest grazer hums back, a fifth lower. You are in a duet now.',
      )
    },
    orchard(k, r) {
      for (let i = 0; i < 20; i++) k.plant('oak', -22 + (i % 5) * 11, -18 + Math.floor(i / 5) * 12, 0.62)
      k.at(0, 0, 28, 0, () => room(k, 11, 8, 3.6, styles.solace.skin, [{ side: 0 }]))
      k.at(0, 0, 28, 0, () => furnish(k, 'home', 10, 7, styles.solace, r))
      for (let i = 0; i < 6; i++) k.post('folk', -16 + i * 6, -6 + (i % 3) * 6, i)
      egg(
        k,
        5.5,
        k.ground(5.5, 5.5),
        5.5,
        'egg:orchard',
        'Pick a sky plum',
        'It floats. You hold on for a moment, both feet off the ground, then sensibly let go.',
      )
      k.at(-24, 0, 26, 0.5, () => speederPark(k, styles.solace, 'speeder', 1))
    },
  },
  kharat: {
    ribroad(k) {
      // The skeleton of something that used to swim through the dunes.
      const b = 0xe6d8b8,
        b2 = 0xc4b08a,
        bone: Fin = { rough: 0.85 }
      const at = (t: number): [number, number] => [Math.sin(t * 3.1) * 16, (t - 0.5) * 190]
      const spine: [number, number, number][] = []
      for (let i = 0; i <= 16; i++) {
        const t = i / 16,
          [x, z] = at(t),
          g = k.ground(x, z),
          big = Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)) ** 0.7,
          h = 7 + big * 19,
          w = 5 + big * 12
        spine.push([x, g + h, z])
        k.tilt(x, g + h, z, 0.1, 0, 0, () =>
          k
            .ball(b, 0, 0, 0, 3.4 * big + 1, 3 * big + 1, 5, bone)
            .cone(b2, 0, 2.6 * big + 1, 0.6, 1.1, 4.4 * big, 2, { ...bone, rot: [0.5, 0, 0] }),
        )
        for (const a of [-1, 1]) {
          const snap = (i * 5 + a) % 7 === 3
          k.curve(
            i % 2 ? b : b2,
            [
              [x, g + h, z],
              [x + a * w * 0.72, g + h * 0.93, z + 1],
              [x + a * w, g + h * 0.5, z + 2],
              ...(snap ? [] : ([[x + a * w * 0.84, g - 1.5, z + 2]] as [number, number, number][])),
            ],
            [1.15 * big + 0.3, 1 * big + 0.3, 0.8 * big + 0.2, 0.34],
            { ...bone, seg: 8 },
          )
          if (!snap) k.block(x + a * w * 0.88, z + 2, g - 1, g + h * 0.4, { r: 0.9 })
        }
      }
      k.curve(b2, spine, [1, 1.8, 1.8, 1], bone)
      // Skull with a mouth to walk through.
      const [sx, sz] = at(-0.13),
        g = k.ground(sx, sz)
      k.at(sx, g, sz, 0.3, () => {
        k.tilt(0, 9, 0, -0.1, 0, 0, () =>
          k
            .ball(b, 0, 2, 2, 19, 11, 24, bone)
            .ball(0x2a1f16, -5.6, 3.4, -5, 5, 4.4, 5, { rough: 1 })
            .ball(0x2a1f16, 5.6, 3.4, -5, 5, 4.4, 5, { rough: 1 }),
        )
        for (const a of [-1, 1])
          k.curve(
            b,
            [
              [a * 8, 7, 6],
              [a * 8.6, 2.6, -3],
              [a * 5, 0.8, -14],
              [a * 1, 0.6, -18],
            ],
            [2, 1.5, 1.2, 0.8],
            bone,
          )
            .block(a * 8.3, 0, -1, 6, { w: 3, d: 14, yaw: a * 0.1 })
            .block(a * 5, -13, -1, 2.4, { w: 2.4, d: 8, yaw: a * 0.5 })
        for (let i = 0; i < 14; i++) {
          const t = (i / 13) * 2 - 1,
            x = t * 8,
            z = -9 - (1 - t * t) * 6
          k.cone(0xf4ead0, x, 4.6, z, 1.1, 4.2, 1.1, { rough: 0.5, rot: [Math.PI, 0, 0], sides: 8 })
          if (i % 2) k.cone(0xf4ead0, x * 0.9, 2, z - 1, 0.9, 3, 0.9, { rough: 0.5, sides: 8 })
        }
        egg(
          k,
          0,
          0,
          2.6,
          'egg:skull',
          'Shout into the skull',
          'Your voice comes back late, and a little too deep. It added a word.',
        )
      })
      relic(k, at(1)[0], k.ground(...at(1)), at(1)[1], 'kharat:0')
      for (let i = 0; i < 5; i++) k.post('post', at(i / 5)[0] + 3, at(i / 5)[1], i)
      k.at(26, k.ground(26, 30), 30, 1, () => speederPark(k, styles.kharat, 'bike', 2))
    },
    crown: (k, r) =>
      wreck(k, r, {
        plate: 0xb9a888,
        plate2: 0x8f7a5c,
        stripe: 0x6f2f24,
        len: 104,
        style: 'wedge',
        pid: 'kharat',
        n: 1,
        text: [
          'Wipe the sand off the screen',
          'NAV: "Recalculating." It has been recalculating for two hundred years. It sounds close to a breakthrough.',
          '',
        ],
      }),
    twosuns(k, r) {
      const c = 0xc9a06c,
        c2 = 0xa67c4c
      for (let i = 0; i < 6; i++)
        k.box(i % 2 ? c2 : c, 0, 1 + i * 2, 4, 52 - i * 7.4, 2.02, 46 - i * 6.6, { ...stone, solid: true })
      // A stair up the front face.
      k.at(0, 0, -26.8, Math.PI, () => stairs(k, 0, 0, 7, 12, c, { run: 0.72, base: -1 }))
      for (const a of [-1, 1])
        for (let i = 0; i < 4; i++)
          column(k, a * 9, -24 - i * 6, 7 + (i % 2) * 1.5, c, c2, i === 2 && a > 0, 1.6)
      k.at(0, 12, 6, 0, () => {
        room(
          k,
          11,
          9,
          5,
          { wall: c, wall2: c2, trim: c2, roof: c2, floor: c2, glow: 0xffb060 },
          [{ side: 0, w: 3, h: 3.6 }],
          { windows: false, t: 0.8 },
        )
        for (const a of [-1, 1])
          k.tube(a < 0 ? 0xffd27a : 0xff8a4a, a * 3, 8.4, 0, 5.6, 0.6, 5.6, {
            glow: 1.2,
            rot: [Math.PI / 2, 0, 0],
            sides: 28,
          }).ring(0xc9a14a, a * 3, 8.4, 0, 3.1, 0.3, metal)
        egg(
          k,
          0,
          0.2,
          1,
          'egg:suns',
          'Put your hand on the altar',
          'Warm from one side, cold from the other. The carving shows two suns. And, scratched in later, a third with teeth.',
        )
      })
      for (let i = 0; i < 5; i++) k.post('post', -12 + i * 6, -32, i)
      crates(k, 24, -24, 3, r)
    },
    echo(k, r) {
      for (let i = 0; i < 4; i++) {
        const x = -34 + i * 24
        k.tilt(x, k.ground(x, 0) + 19, 0, 0, 0.2 * i, 0.06, () =>
          k
            .ball(0xb98250, 0, 0, 0, 9 + i * 2, 5, 52, { rough: 0.95 })
            .ball(0xcf9a64, 1, 1.6, 0, 7 + i * 2, 4, 46, { rough: 0.95 }),
        )
      }
      camp(k, r, 'kharat', [
        'dice',
        "Roll the raiders' dice",
        'Six sixes. You check the dice. Every side is a six. You respect that.',
      ])
    },
    hermitage(k, r) {
      const s = styles.kharat
      k.at(0, 0, 0, 2, () => {
        room(k, 8, 7, 3.1, s.skin, [{ side: 0 }], { t: 0.6 })
        k.dome(s.skin.roof, 0, 3.2, 0, 8.6, 5, 7.8, { rough: 0.95 })
        furnish(k, 'home', 7, 6, s, r)
        k.post('folk', 2.6, 0, 1)
        egg(
          k,
          -2.2,
          0.1,
          -1,
          'lore:hermit',
          'Look inside the old trunk',
          'A brown robe, folded twice. A toy starship. A letter that begins "When you are older" and never ends.',
          'lore',
        )
      })
      for (let i = 0; i < 4; i++)
        k.at(
          Math.cos(i * 1.6) * 13,
          k.ground(Math.cos(i * 1.6) * 13, Math.sin(i * 1.6) * 13),
          Math.sin(i * 1.6) * 13,
          i,
          () => vaporator(k),
        )
    },
    sink(k) {
      // The mouth in the pit. Teeth ring the throat.
      const y = k.ground(0, 0)
      k.tube(0x2a120c, 0, y + 0.6, 0, 17, 1.6, 17, { rough: 0.7, sides: 30 })
        .ring(0xa35a3a, 0, y + 1.6, 0, 9.4, 1.5, { rough: 0.6, rot: [Math.PI / 2, 0, 0] })
        .ring(0x7a3626, 0, y + 1.3, 0, 7, 1, { rough: 0.5, rot: [Math.PI / 2, 0, 0] })
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 18 - j * 3; i++) {
          const a = (i / (18 - j * 3)) * 6.283 + j * 0.2,
            d = 9.4 - j * 2.2
          k.curve(
            0xeadfc4,
            [
              [Math.cos(a) * d, y + 1.2, Math.sin(a) * d],
              [Math.cos(a) * (d - 0.4), y + 3.4 - j * 0.5, Math.sin(a) * (d - 0.4)],
              [Math.cos(a) * (d - 2.2), y + 4.4 - j * 0.6, Math.sin(a) * (d - 2.2)],
            ],
            [0.5, 0.36, 0.03],
            { rough: 0.4, seg: 6 },
          )
        }
      for (let i = 0; i < 5; i++)
        k.curve(
          0x8a4630,
          [
            [Math.cos(i * 1.3) * 7, y, Math.sin(i * 1.3) * 7],
            [Math.cos(i * 1.3) * 10, y + 9, Math.sin(i * 1.3) * 10],
            [Math.cos(i * 1.3 + 0.5) * 17, y + 7, Math.sin(i * 1.3 + 0.5) * 17],
            [Math.cos(i * 1.3 + 0.8) * 21, y + 1.4, Math.sin(i * 1.3 + 0.8) * 21],
          ],
          [1.1, 0.9, 0.6, 0.1],
          { rough: 0.5 },
        )
      const x = 74
      egg(
        k,
        x,
        k.ground(x, 0),
        0,
        'secret:sink',
        'Throw a coin into the pit',
        'Silence. Then a wet, grateful burp. Somewhere below, a pile of two hundred years of coins shifts.',
        'secret',
      )
      k.at(x, k.ground(x, 4), 4, 0, () =>
        k
          .box(0x7a5638, 0, 1, 0, 2.6, 1, 0.12, { rough: 0.9 })
          .box(0xb23a2c, 0, 1.1, -0.08, 1.8, 0.2, 0.04, { rough: 0.9 })
          .tube(0x7a5638, 0, 0.5, 0.1, 0.16, 1.6, 0.16, { rough: 0.9, solid: true }),
      )
    },
    vapor(k, r) {
      for (let i = 0; i < 12; i++) {
        const x = -27 + (i % 4) * 18,
          z = -22 + Math.floor(i / 4) * 20
        if (Math.hypot(x, z) > 9) k.at(x, k.ground(x, z), z, i, () => vaporator(k))
      }
      k.at(0, 0, 0, 0, () => hutLab(k, r, 'kharat', 9, 8))
      for (let i = 0; i < 6; i++) k.post('folk', -14 + i * 6, -10 + (i % 2) * 22, i)
      egg(
        k,
        9,
        0,
        -2,
        'egg:vapor',
        'Kick the noisy collector',
        'It coughs, apologises in binary, and gives you a perfect cup of cold water.',
      )
      k.at(20, 0, -9, 0, () => speederPark(k, styles.kharat, 'speeder', 1))
      relic(k, -34, k.ground(-34, 30), 30, 'kharat:2')
    },
  },
  veyra: {
    mother(k) {
      // A hollow tree as wide as a plaza. A ramp climbs its inner wall to a balcony.
      const bark = 0x5f4a34,
        bark2 = 0x473524,
        glow = 0x7dffc2,
        R = 19
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * 6.283,
          door = i === 0 || i === 7 || i === 13
        k.at(-Math.sin(a) * R, 0, -Math.cos(a) * R, a, () => {
          if (door)
            k.box(bark, 0, 30, 0, 6.6, 46, 5, { rough: 1, bevel: 0.7 }).block(0, 0, 7, 50, { w: 6.4, d: 4 })
          else
            k.box(i % 2 ? bark : bark2, 0, 25, 0, 6.8, 56, 5.4, { rough: 1, bevel: 0.8 }).block(
              0,
              0,
              -3,
              50,
              { w: 6.6, d: 4.4 },
            )
          k.curve(
            i % 2 ? bark2 : bark,
            [
              [0, 52, -2],
              [0.6, 30, -2.6],
              [-0.5, 12, -3.4],
              [0.2, 3.4, -8 - (i % 3) * 3],
              [0, -1, -16 - (i % 4) * 4],
            ],
            [1.6, 1.7, 1.9, 1.5, 0.6],
            { rough: 1, seg: 9 },
          )
          if (!door) k.block(0, -5.5, -2, 5, { w: 3, d: 6 })
        })
      }
      k.tube(bark, 0, 72, 0, 41, 44, 41, { rough: 1, top: 0.36, sides: 20 })
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7,
          h = 62 + (i % 4) * 9,
          d = 44 + (i % 3) * 12
        k.curve(
          bark,
          [
            [Math.cos(a) * 12, h, Math.sin(a) * 12],
            [Math.cos(a) * d * 0.55, h + 12, Math.sin(a) * d * 0.55],
            [Math.cos(a + 0.2) * d, h + 15, Math.sin(a + 0.2) * d],
          ],
          [5, 3, 1],
          { rough: 1, seg: 8 },
        )
        for (let j = 0; j < 4; j++)
          k.plant(
            'crown',
            Math.cos(a + 0.2) * d + Math.cos(j * 1.6) * 13,
            Math.sin(a + 0.2) * d + Math.sin(j * 1.6) * 13,
            1 + ((i + j) % 3) * 0.12,
            h + 18 + (j % 2) * 7,
          )
        for (let j = 0; j < 3; j++)
          k.limb(
            0x6fbf8f,
            [Math.cos(a) * d * (0.5 + j * 0.15), h + 11, Math.sin(a) * d * (0.5 + j * 0.15)],
            [Math.cos(a) * d * (0.5 + j * 0.15), h - 16 - j * 7, Math.sin(a) * d * (0.5 + j * 0.15)],
            0.09,
            0.05,
            { glow: 1, plain: true },
          ).ball(
            glow,
            Math.cos(a) * d * (0.5 + j * 0.15),
            h - 17 - j * 7,
            Math.sin(a) * d * (0.5 + j * 0.15),
            1,
            1.4,
            1,
            { glow: 2.6 },
          )
      }
      for (let i = 0; i < 7; i++)
        k.plant('crown', i ? Math.cos(i * 1.05) * 24 : 0, i ? Math.sin(i * 1.05) * 24 : 0, 1.5, i ? 100 : 112)
      // Heart.
      k.tube(bark2, 0, 0.25, 0, 30, 0.5, 30, { rough: 1, solid: true, sides: 24 })
      for (let i = 0; i < 7; i++)
        k.curve(
          i % 2 ? 0x4fae88 : bark2,
          [
            [Math.cos(i * 0.9) * 5, 0, Math.sin(i * 0.9) * 5],
            [Math.cos(i * 0.9 + 0.8) * 2.4, 6, Math.sin(i * 0.9 + 0.8) * 2.4],
            [Math.cos(i * 0.9 + 2) * 3, 14, Math.sin(i * 0.9 + 2) * 3],
            [0, 34, 0],
          ],
          [0.8, 0.5, 0.4, 0.2],
          { rough: 0.9, glow: i % 2 ? 0.7 : 0 },
        )
      k.ball(glow, 0, 9, 0, 4.4, 6.4, 4.4, { glow: 2.2, rough: 0.3 })
        .lamp(0, 8, 0, glow, 4)
        .block(0, 0, 0, 12, { r: 3 })
      // Spiral ramp.
      const steps = 74
      for (let i = 0; i < steps; i++) {
        const a = 0.5 + i * 0.105,
          y = 0.5 + i * 0.3
        k.at(-Math.sin(a) * 14.6, 0, -Math.cos(a) * 14.6, a, () => {
          k.box(0x7a5f44, 0, y - 0.2, 0, 1.75, 0.45, 3.6, { rough: 0.95 }).block(0, 0, y - 0.9, y + 0.02, {
            w: 1.8,
            d: 3.6,
          })
          if (i % 4 === 0)
            k.limb(bark2, [0, y, 1.7], [0, y + 1.1, 1.7], 0.07, 0.07, { rough: 1, plain: true }).ball(
              i % 8 ? glow : 0xffc872,
              0,
              y + 1.25,
              1.7,
              0.3,
              0.3,
              0.3,
              { glow: 2.6 },
            )
        })
      }
      const end = 0.5 + steps * 0.105,
        top = 0.5 + (steps - 1) * 0.3
      k.at(-Math.sin(end + 0.15) * 13.4, top, -Math.cos(end + 0.15) * 13.4, end + 0.15, () => {
        k.box(0x7a5f44, 0, -0.2, 0, 7, 0.44, 6, { rough: 0.95, solid: true })
        relic(k, 1.5, 0.05, -1, 'veyra:0')
        egg(
          k,
          -1.8,
          0.02,
          0.6,
          'egg:mother',
          'Put your ear to the wood',
          'A slow thump. You count. One beat for every minute. It has just noticed you: two beats.',
        )
      })
      for (let i = 0; i < 6; i++) k.post('folk', Math.cos(i) * 9, Math.sin(i) * 9, i)
      egg(
        k,
        0,
        0,
        -32,
        'lore:mother',
        'Read the carved names',
        'Forty generations of children, each one a hand higher than the last. The lowest carving is not a human hand.',
        'lore',
      )
    },
    stair(k, r) {
      const c = 0x7d8a72,
        c2 = 0x626e58
      for (let i = 0; i < 7; i++)
        k.box(i % 2 ? c2 : c, 0, 1 + i * 2, 0, 48 - i * 5.6, 2.02, 48 - i * 5.6, { ...stone, solid: true })
      k.at(0, 0, -33, Math.PI, () => stairs(k, 0, 0, 8, 14, c, { run: 0.72, base: -1 }))
      for (const a of [-1, 1])
        k.at(a * 6.5, 0, -31, 0, () =>
          k
            .ball(c, 0, 2.4, 0, 4, 4.6, 4, { ...stone, solid: true })
            .ball(0x7dffc2, -0.9, 3, -1.7, 0.7, 0.5, 0.4, { glow: 2.4 })
            .ball(0x7dffc2, 0.9, 3, -1.7, 0.7, 0.5, 0.4, { glow: 2.4 })
            .box(c2, 0, 1.6, -1.8, 1.8, 0.3, 0.5, stone),
        )
      k.at(0, 14, 0, 0, () => {
        for (const a of [-1, 1])
          for (const b of [-1, 1]) k.tube(c, a * 4.4, 2.5, b * 4.4, 1.3, 5, 1.3, { ...stone, solid: true })
        k.box(c2, 0, 5.4, 0, 11.5, 0.9, 11.5, { ...stone, solid: true })
          .box(c, 0, 6.3, 0, 8, 1, 8, stone)
          .tube(c2, 0, 0.5, 0, 2.6, 1, 2.6, { ...stone, solid: true, sides: 6 })
          .tube(0x7dffc2, 0, 1.04, 0, 1.8, 0.08, 1.8, { glow: 2.2, sides: 6 })
          .lamp(0, 2.5, 0, 0x7dffc2, 1.6)
        egg(
          k,
          0,
          0.02,
          -2.6,
          'egg:stair',
          'Step on the worn stone',
          'Every frog in the valley goes quiet. You step off. They all start again, slightly offended.',
        )
      })
      for (let i = 0; i < 4; i++) column(k, i % 2 ? 29 : -29, i < 2 ? -24 : 18, 8, c, c2, i === 1, 1.8)
      // A tunnel through the base holds the relic.
      k.at(31, k.ground(31, 0), 0, 0, () => relic(k, 0, 0, 0, 'veyra:1'))
      for (let i = 0; i < 5; i++) k.post('post', -14 + i * 7, -37, i)
    },
    nightjar: (k, r) =>
      wreck(k, r, {
        plate: 0x6f7a5a,
        plate2: 0x4d5743,
        stripe: 0xc98b3a,
        len: 78,
        style: 'box',
        pid: 'veyra',
        n: 2,
        text: [
          'Open the cargo manifest',
          'Forty crates of "garden supplies". Every crate is ticking. They have been ticking for eleven years. Probably fine.',
          '',
        ],
      }),
    listening(k, r) {
      k.at(0, 0, 0, 0.6, () => hutLab(k, r, 'veyra'))
      k.at(0, 0, -17, 0, () => {
        for (let i = 0; i < 4; i++)
          k.limb(
            0x4a3323,
            [Math.cos(i * 1.57) * 3, 0, Math.sin(i * 1.57) * 3],
            [Math.cos(i * 1.57) * 2, 15, Math.sin(i * 1.57) * 2],
            0.3,
            0.25,
            { rough: 1 },
          ).block(Math.cos(i * 1.57) * 3, Math.sin(i * 1.57) * 3, 0, 4, { r: 0.35 })
        k.box(0x6e4f35, 0, 15, 0, 7, 0.4, 7, { rough: 0.95 }).box(0x55683a, 0, 18.6, 0, 8, 0.4, 8, {
          rough: 1,
          rot: [0.1, 0.2, 0],
        })
      })
      egg(
        k,
        4,
        0,
        8,
        'egg:listening',
        'Put on the headphones',
        'Forest. Wind. Someone breathing, very close to the microphone. The microphone is forty metres up.',
      )
      for (let i = 0; i < 5; i++) k.post('post', Math.cos(i * 1.3) * 11, Math.sin(i * 1.3) * 11, i)
    },
    snare: (k, r) =>
      camp(k, r, 'veyra', [
        'snare',
        'Pet the camp dog',
        'It is not a dog. It enjoys it anyway. You agree never to speak of this again.',
      ]),
    den(k) {
      for (let i = 0; i < 12; i++) {
        const a = i * 0.52,
          d = 20 + (i % 4) * 8,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d,
          y = k.ground(x, z)
        k.gem(i % 2 ? 0x5a6350 : 0x6d775f, x, y + 2, z, 8, 8 + (i % 3) * 3, 7, { ...stone, solid: true })
      }
      for (let i = 0; i < 6; i++)
        k.curve(
          0xe0d6bd,
          [
            [i * 2 - 6, k.ground(i * 2 - 6, 2) + 0.1, 2 + (i % 2)],
            [i * 2 - 5, k.ground(i * 2 - 5, 3) + 0.9, 3],
            [i * 2 - 4.4, k.ground(i * 2 - 4, 4) + 0.1, 4],
          ],
          [0.14, 0.1],
          { rough: 0.6, seg: 5 },
        )
      egg(
        k,
        0,
        k.ground(0, 0),
        0,
        'secret:den',
        'Inspect the smallest nest',
        'One sock, one medal, one tiny prowler asleep on both. It opens an eye. It decides you may live.',
        'secret',
      )
    },
    glowfen(k) {
      for (let i = 0; i < 26; i++) {
        const a = i * 2.4,
          d = 8 + i * 1.5,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d,
          y = k.ground(x, z),
          h = 2.4 + (i % 5) * 1.5,
          c = [0x5affc0, 0x6fb0ff, 0xc08aff][i % 3]
        k.curve(
          0xd9e6d0,
          [
            [x, y - 0.5, z],
            [x + 0.3, y + h * 0.5, z],
            [x, y + h, z + 0.2],
          ],
          [0.3, 0.2, 0.18],
          { rough: 0.6, glow: 0.12 },
        )
          .dome(c, x, y + h - 0.3, z + 0.2, 2 + (i % 4) * 0.9, 1.5, 2 + (i % 4) * 0.9, {
            rough: 0.35,
            glow: 1.1,
          })
          .tube(c, x, y + h - 0.32, z + 0.2, 1.8 + (i % 4) * 0.85, 0.06, 1.8 + (i % 4) * 0.85, { glow: 2 })
          .block(x, z, y - 1, y + h * 0.8, { r: 0.35 })
        if (i % 6 === 0) k.lamp(x, y + h * 0.7, z, c, 1.5)
      }
      egg(
        k,
        0,
        k.ground(0, 0),
        0,
        'egg:fen',
        'Clap your hands',
        'Ten thousand lights go out. In the dark, something claps back.',
      )
    },
  },
  nerith: {
    hand(k) {
      // A stone hand as tall as a tower reaches out of the sea and holds a lantern.
      const c = 0x7f8f92,
        c2 = 0x647478,
        sea: Fin = { rough: 0.8 }
      k.curve(
        c,
        [
          [0, -34, 0],
          [0, -10, 0],
          [1, 12, 0],
          [0, 24, 1],
        ],
        [15, 13, 11.5, 13],
        { ...sea, flat: 0.62, seg: 18 },
      )
      k.ball(c, 0, 27, 0, 32, 22, 17, sea)
      const finger = (x: number, lean: number, h: number, w: number) => {
        k.curve(
          c,
          [
            [x * 0.9, 30, 1],
            [x * 1.05 + lean, 30 + h * 0.45, 3],
            [x + lean * 1.4, 30 + h * 0.85, -3],
            [x + lean, 30 + h * 0.94, -9],
          ],
          [w, w * 0.9, w * 0.8, w * 0.55],
          { ...sea, seg: 12 },
        )
        k.ring(c2, x * 1.05 + lean, 30 + h * 0.45, 3, w * 0.95, 0.3, { ...sea, rot: [Math.PI / 2, 0, 0] })
      }
      finger(-10.5, -1.5, 25, 3.3)
      finger(-3.6, -0.4, 31, 3.6)
      finger(3.6, 0.6, 30, 3.6)
      finger(10.4, 1.6, 23, 3)
      k.curve(
        c,
        [
          [13, 20, -1],
          [21, 28, -5],
          [20, 38, -10],
          [14, 43, -13],
        ],
        [5, 4.2, 3.5, 2.2],
        { ...sea, seg: 12 },
      )
      for (let i = 0; i < 18; i++)
        k.ball(
          [0x3f6a5a, 0x557f5f][i % 2],
          Math.cos(i * 1.9) * 11,
          2 + (i % 5) * 3.4,
          Math.sin(i * 1.9) * 7,
          4.5,
          2.4,
          3.4,
          { rough: 1 },
        )
      k.ball(0xffe2a0, 0, 44, -6, 8, 8, 8, { glow: 2.6, rough: 0.2 })
        .ring(0xc9a14a, 0, 44, -6, 5, 0.4, metal)
        .ring(0xc9a14a, 0, 44, -6, 5, 0.4, { ...metal, rot: [0, Math.PI / 2, 0] })
        .lamp(0, 30, -14, 0xffe2a0, 5)
      k.block(0, 0, -40, 30, { w: 22, d: 14 })
      // Scaffold: dock, stair and a lookout at the wrist.
      k.at(0, 0, -22, 0, () => {
        k.box(0x77858d, 0, 0.5, 0, 22, 0.8, 12, { rough: 0.8, solid: true })
        for (const a of [-1, 1])
          for (const b of [-1, 1]) k.tube(0x3f5866, a * 10, -14, b * 5, 1, 32, 1, { ...metal, solid: true })
        k.at(-6, 0.9, -3, 0, () => speederPark(k, styles.nerith, 'skimmer', 1))
        k.at(9, 0.9, 5, Math.PI / 2, () => stairs(k, 0, 0, 3, 11, 0x77858d, { rails: 0x3f5866, run: 0.66 }))
        k.box(0x77858d, -15, 11.7, 5, 8, 0.4, 6, { rough: 0.8, solid: true })
        for (const b of [-1, 1])
          k.tube(0x3f5866, -17, -3, 5 + b * 2.4, 0.6, 29, 0.6, { ...metal, solid: true })
        rail(k, -19, 2, -11.4, 2, 11.9, 0x3f5866, 0xa8e6ff)
        for (let i = 0; i < 7; i++) k.at(-4 + i * 2, 0.9, i % 2 ? -1 : 2.4, 0, () => k.post('post', 0, 0, i))
        relic(k, -17, 11.9, 6, 'nerith:0')
        egg(
          k,
          -12.6,
          11.9,
          6.4,
          'egg:hand',
          'Shake the hand',
          'You press your palm to the stone. Far below the waves, another hand opens.',
        )
        egg(
          k,
          4,
          0.9,
          -3.4,
          'lore:hand',
          'Read the warning sign',
          '"DO NOT LIGHT THE LANTERN." Below it, in newer paint: "sorry".',
          'lore',
        )
      })
    },
    hymn(k, r) {
      const c = 0xa9b3ac,
        c2 = 0x87938c
      k.tube(c2, 0, 0.2, 0, 48, 0.8, 48, { ...stone, solid: true, sides: 8 })
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283 + 0.39
        column(k, Math.sin(a) * 20, Math.cos(a) * 20, i % 3 ? 11 : 6, c, c2, i % 3 === 0, 2)
      }
      k.tube(c, 0, 1.2, 4, 18, 1.2, 18, { ...stone, solid: true, sides: 8 })
      k.at(0, 1.8, 4, 0, () => {
        room(
          k,
          11,
          10,
          6,
          { wall: c, wall2: c2, trim: c2, roof: c2, floor: c2, glow: 0xa8e6ff },
          [{ side: 0, w: 3, h: 4 }],
          { windows: false, t: 0.8 },
        )
        k.cone(c, 0, 9, 0, 12, 6, 12, { ...stone, sides: 8 })
          .tube(0x6fd0e6, 0, 0.5, 1.5, 3.4, 0.8, 3.4, { glow: 0.7, rough: 0.1, solid: true })
          .lamp(0, 3, 1, 0x6fd0e6, 1.6)
        egg(
          k,
          0,
          0.2,
          -1.4,
          'egg:hymn',
          'Drop a pebble in the pool',
          'The ripples run inward. A moment later the pebble is back in your hand, and it is wet with salt.',
        )
      })
      k.at(0, 0.6, -6.6, Math.PI, () => stairs(k, 0, 0, 5, 1.2, c2))
      relic(k, -14, k.ground(-14, 21) < 0.5 ? 0.6 : k.ground(-14, 21), 15, 'nerith:1')
      for (let i = 0; i < 5; i++) k.post('post', -10 + i * 5, -14, i)
      crates(k, 15, -12, 3, r)
    },
    saltgrave(k, r) {
      // The hull lies across a reef with its deck just above the swell.
      k.at(0, 1.6 - k.y, 0, 0, () =>
        wreck(k, r, {
          plate: 0x7c8a8c,
          plate2: 0x5a676a,
          stripe: 0xa8432f,
          len: 88,
          style: 'box',
          pid: 'nerith',
          n: 2,
          text: [
            'Ring the ship bell',
            'It rings once. From under the keel, politely, a second bell answers.',
            '',
          ],
        }),
      )
      k.box(0x5a676a, 0, -12, 0, 22, 26, 100, { rough: 1, solid: true })
      k.at(18, 0.6 - k.y, 0, 0, () => {
        k.box(0x77858d, -8.4, 0.3, 0, 4, 1, 5, { rough: 0.9, solid: true })
        k.box(0x77858d, 0, -0.2, 0, 14, 0.7, 12, { rough: 0.9, solid: true })
        k.at(2, 0, 0, 0, () => speederPark(k, styles.nerith, 'skimmer', 1))
      })
    },
    lastlight(k, r) {
      k.tube(0xe6e9e6, 0, 11, 0, 9, 24, 9, { rough: 0.6, top: 0.34, solid: true, sides: 24 })
      for (let i = 0; i < 3; i++)
        k.tube(0xb8432f, 0, 4 + i * 7, 0, 8.7 - i * 0.95, 2.6, 8.7 - i * 0.95, {
          rough: 0.6,
          sides: 24,
          top: 0.48,
        })
      k.tube(0x3f5866, 0, 23.2, 0, 9.4, 0.6, 9.4, { ...metal, solid: true, sides: 24 })
        .tube(0xffe2a0, 0, 25.4, 0, 4.4, 3.6, 4.4, { glow: 2.4, solid: true, sides: 16 })
        .cone(0x3f5866, 0, 28.6, 0, 7, 3, 7, { ...metal, sides: 16 })
        .lamp(0, 25, 0, 0xffe2a0, 4)
      // Steps wind up the outside.
      for (let i = 0; i < 68; i++) {
        const a = i * 0.2,
          y = 0.34 * (i + 1),
          rad = 6.3 - y * 0.034
        k.at(-Math.sin(a) * rad, 0, -Math.cos(a) * rad, a, () =>
          k
            .box(0x87938c, 0, y - 0.15, 0, 1.5, 0.3, 2.2, { rough: 0.9 })
            .block(0, 0, y - 0.8, y, { w: 1.55, d: 2.2 }),
        )
      }
      egg(
        k,
        3.6,
        23.5,
        0,
        'egg:light',
        "Sign the keeper's guest book",
        'The last entry is dated tomorrow. It is in your handwriting. It says the view was nice.',
      )
      k.at(-15, k.ground(-15, 8), 8, 1.2, () => {
        room(k, 9, 7, 3.3, styles.nerith.skin, [{ side: 0 }])
        furnish(k, 'home', 8, 6, styles.nerith, r)
      })
      for (let i = 0; i < 4; i++) k.post('post', Math.cos(i * 1.5) * 11, Math.sin(i * 1.5) * 11, i)
    },
    wreckers: (k, r) =>
      camp(k, r, 'nerith', [
        'parrot',
        'Talk to the bird',
        '"Trust nobody," says the bird. Then, quieter: "Especially the bird."',
      ]),
    shallows(k) {
      for (let i = 0; i < 16; i++) {
        const a = i * 2.4,
          d = 10 + i * 3,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d,
          y = k.ground(x, z)
        k.ball([0xd97a5a, 0xc9a85a, 0x8a6fb5][i % 3], x, y + 0.8, z, 3 + (i % 3), 2.4, 3 + (i % 2) * 2, {
          rough: 0.9,
          solid: true,
        })
        for (let j = 0; j < 5; j++)
          k.curve(
            [0xe08a6a, 0x9a7fc5][j % 2],
            [
              [x + j * 0.5 - 1, y + 1, z],
              [x + j * 0.7 - 1.5, y + 2.6, z + 0.4],
              [x + j - 2.1, y + 3.4 + (j % 2), z + 0.2],
            ],
            [0.3, 0.22, 0.1],
            { rough: 0.8, seg: 6 },
          )
      }
      egg(
        k,
        0,
        k.ground(0, 0),
        0,
        'secret:shell',
        'Look under the big shell',
        'A crawler the size of a thumb salutes you. It wears a bottle cap. It is clearly the admiral.',
        'secret',
      )
    },
    kite(k) {
      const s = styles.nerith
      for (let i = 0; i < 5; i++) {
        const x = -14 + i * 7,
          z = (i % 2) * 8 - 4,
          y = k.ground(x, z)
        k.tube(colors.steel, x, y + 3, z, 0.16, 6, 0.16, { ...metal, solid: true }).limb(
          0xeeeeee,
          [x, y + 6, z],
          [x + 9, y + 24 + i * 3, z - 12],
          0.03,
          0.03,
          { rough: 1, plain: true },
        )
        k.tilt(x + 9, y + 24 + i * 3, z - 12, 0.5, 0.6, 0.3, () =>
          k
            .box(s.cloth[i % 4], 0, 0, 0, 3.4, 0.06, 2.4, { rough: 0.9 })
            .box(s.cloth[(i + 1) % 4], 0, 0.02, 2.6, 0.5, 0.05, 3.4, { rough: 0.9 }),
        )
      }
      k.at(0, k.ground(0, 12), 12, Math.PI, () => {
        room(k, 8, 7, 3.2, s.skin, [{ side: 0 }])
      })
      egg(
        k,
        0,
        k.ground(0, -2),
        -2,
        'egg:kite',
        'Pull a kite string',
        'It pulls back. Hard. Something up in the cloud is playing too.',
      )
      for (let i = 0; i < 5; i++) k.post('folk', -10 + i * 5, 3, i)
    },
  },
  morrow: {
    bastion(k, r) {
      // A forked black fortress over a fall of lava.
      const c = 0x1f1d21,
        c2 = 0x2f2b30,
        hot = 0xff5a1e,
        f: Fin = { rough: 0.35, metal: 0.6, bevel: 0.2 }
      k.box(c2, 0, 1.2, 6, 64, 3, 46, { ...f, solid: true }).box(c, 0, 3.4, 9, 54, 1.6, 36, {
        ...f,
        solid: true,
      })
      k.at(0, 0, -17 - 5, Math.PI, () => stairs(k, 0, 0, 12, 2.7, c2, { base: -2 }))
      k.at(0, 2.7, -9 - 3.1, Math.PI, () => stairs(k, 0, 0, 12, 1.5, c2, { base: -2 }))
      for (const a of [-1, 1]) {
        k.at(a * 17, 4, 14, 0, () => {
          const tower = (w: number, y0: number, y1: number, x: number, lean: number) =>
            k.tilt(x, (y0 + y1) / 2, 0, 0, 0, lean, () =>
              k.tube(c, 0, 0, 0, w, y1 - y0, w * 0.8, { ...f, top: 0.36, sides: 6 }),
            )
          tower(17, 0, 52, 0, a * 0.05)
          tower(11, 40, 92, -a * 1.6, a * -0.03)
          k.cone(c2, -a * 2.6, 104, 0, 6.6, 26, 5.4, { ...f, sides: 6 }).block(0, 0, -2, 90, { r: 8 })
          for (let i = 0; i < 11; i++)
            k.box(hot, -a * 0.6, 10 + i * 7.4, -6.9 + i * 0.3, 1, 3.6, 0.5, { glow: 2.6 })
          for (let i = 0; i < 4; i++)
            k.box(c2, a * (9 - i * 0.6), 12 + i * 16, 0, 5, 11, 1, { ...f, rot: [0, 0, -a * 0.4] })
        })
        k.at(a * 27, 2.7, -12, 0, () =>
          k
            .tube(c, 0, 4, 0, 3, 8, 3, { ...f, solid: true, sides: 6 })
            .tube(hot, 0, 8.4, 0, 2, 0.8, 2, { glow: 3.4 })
            .cone(hot, 0, 9.6, 0, 1.6, 2.4, 1.6, { glow: 4, sides: 7 })
            .lamp(0, 9, 0, hot, 2),
        )
      }
      // Bridge between the prongs, and the fall behind the throne hall.
      k.box(c2, 0, 50, 14, 30, 3, 5, f).box(hot, 0, 48.3, 14, 26, 0.3, 3, { glow: 2.4 })
      k.box(hot, 0, 22, 30, 15, 44, 1.2, { glow: 2.6, rough: 0.9 })
        .box(0xffc04a, 1.5, 22, 29.3, 4, 44, 0.5, { glow: 3.2 })
        .box(0xffc04a, -4.4, 20, 29.3, 1.4, 40, 0.5, { glow: 3.2 })
        .lamp(0, 14, 24, hot, 4)
        .block(0, 30, 0, 44, { w: 16, d: 3 })
      k.at(0, 4.2, 10, 0, () => {
        room(
          k,
          18,
          22,
          11,
          { wall: c, wall2: c2, trim: 0x5a3a30, roof: c, floor: 0x1a181b, glow: hot, fin: f },
          [{ side: 0, w: 5, h: 6.5 }],
          { windows: false, t: 0.9 },
        )
        for (const a of [-1, 1])
          for (let i = 0; i < 4; i++)
            k.tube(c2, a * 6.4, 5.4, -7 + i * 4.6, 1.3, 11, 1.3, { ...f, solid: true, sides: 6 }).box(
              hot,
              a * 8.5,
              5,
              -7 + i * 4.6,
              0.3,
              7,
              0.5,
              { glow: 2.4 },
            )
        k.box(0x6a1712, 0, 0.14, -2, 3, 0.05, 16, { rough: 0.95 })
          .box(c2, 0, 0.5, 7.6, 9, 1, 5, { ...f, solid: true })
          .at(0, 0, 0, 0, () =>
            k
              .box(c, 0, 1.9, 8, 2.4, 1.8, 2, { ...f, solid: true })
              .box(c, 0, 4.4, 9, 3, 6.4, 0.7, f)
              .cone(c, -1.4, 8.4, 9, 0.7, 2.6, 0.7, f)
              .cone(c, 1.4, 8.4, 9, 0.7, 2.6, 0.7, f),
          )
        k.box(c2, 0, 0.25, 4.7, 5, 0.5, 0.9, { ...f, solid: true }).lamp(0, 7, 4, hot, 2)
        egg(
          k,
          0,
          1,
          6.4,
          'egg:bastion',
          'Sit on the throne',
          'Deeply uncomfortable. Under the armrest, in tiny letters: "buy cushion".',
        )
        k.post('guard', 3, 3, 0).post('guard', -3, 3, 0)
      })
      relic(k, 25, 4.2, 22, 'morrow:0')
      for (let i = 0; i < 6; i++) k.post('guard', -20 + i * 8, -14, 0)
    },
    crucible(k) {
      for (let i = 0; i < 14; i++) {
        const a = i * 0.449,
          d = 48 + (i % 3) * 9,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d,
          y = k.ground(x, z)
        k.cone(0x26222a, x, y + 4, z, 5, 11 + (i % 4) * 3, 5, {
          rough: 0.25,
          metal: 0.3,
          sides: 5,
          solid: true,
        })
      }
      egg(
        k,
        42,
        k.ground(42, 0),
        0,
        'egg:crucible',
        'Toast a ration bar',
        'Perfectly golden. Tastes of sulphur and triumph.',
      )
      relic(k, -56, k.ground(-56, -14), -14, 'morrow:1')
      k.lamp(0, k.ground(0, 0) + 8, 0, 0xff6a20, 5)
    },
    glasshouse(k, r) {
      const g = 0x3a2f3c
      k.tube(0x2a262b, 0, 0.2, 0, 40, 0.7, 40, { ...stone, solid: true, sides: 6 })
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.283
        k.at(-Math.sin(a) * 15, 0, -Math.cos(a) * 15, a, () => {
          k.curve(
            g,
            [
              [-7.5, 0, 0],
              [-6, 12, 1.5],
              [0, 21, 9],
            ],
            [0.9, 0.7, 0.3],
            { rough: 0.12, metal: 0.5, seg: 6 },
          ).block(-7.5, 0, 0, 12, { r: 1 })
          if (i % 2) {
            // Stained panes in dark leading.
            const hue = [
              [0xc9481f, 0xff8a3a, 0xffc060],
              [0x7a2f6a, 0xb04a8a, 0xff7a5a],
              [0xc97a1f, 0xffb04a, 0xfff0b0],
            ][(i - 1) / 2]
            k.tilt(0, 6.2, 0.8, 0.12, 0, 0, () => {
              for (let u = 0; u < 4; u++)
                for (let v = 0; v < 5; v++) {
                  const near = Math.hypot(u - 1.5, v - 2.4)
                  k.box(
                    hue[near < 1.2 ? 2 : (u + v) % 2],
                    (u - 1.5) * 2.75,
                    (v - 2) * 2.3,
                    0,
                    2.6,
                    2.15,
                    0.16,
                    {
                      glow: near < 1.2 ? 0.9 : 0.35,
                      rough: 0.08,
                    },
                  )
                }
              for (let u = 0; u < 5; u++) k.box(g, (u - 2) * 2.75, 0, 0, 0.26, 11.7, 0.34, metal)
              for (let v = 0; v < 6; v++) k.box(g, 0, (v - 2.5) * 2.3, 0, 11.2, 0.22, 0.32, metal)
            })
            k.block(0, 0.6, 0, 8, { w: 11, d: 0.5 })
          }
        })
      }
      k.tube(0x15121a, 0, 1, 0, 5, 1.2, 5, { rough: 0.1, metal: 0.5, solid: true, sides: 6 })
        .gem(0xffa060, 0, 4, 0, 2.4, 4, 2.4, { glow: 1.6, rough: 0.1 })
        .lamp(0, 4, 0, 0xffa060, 2.4)
      egg(
        k,
        0,
        0.6,
        -4.4,
        'lore:glass',
        'Look into the black glass',
        'Your reflection arrives half a second late. It looks tired. It mouths: "left door".',
        'lore',
      )
      for (let i = 0; i < 4; i++) k.post('post', Math.cos(i * 1.6) * 11, Math.sin(i * 1.6) * 11, i)
    },
    ironpyre: (k, r) =>
      wreck(k, r, {
        plate: 0x767c84,
        plate2: 0x565b63,
        stripe: 0xa32a20,
        len: 96,
        style: 'spine',
        pid: 'morrow',
        n: 2,
        text: [
          'Wake the dead terminal',
          'ORDER 1: hold the bridge. ORDER 2: hold the bridge. ORDER 3: is anyone there? ORDER 4: please.',
          '',
        ],
      }),
    tapper(k, r) {
      for (let i = 0; i < 3; i++)
        k.at([-20, 18, 4][i], k.ground([-20, 18, 4][i], [4, 8, 24][i]), [4, 8, 24][i], i, () => {
          k.tube(0x3a3538, 0, 4, 0, 7, 9, 7, { ...metal, solid: true, sides: 18 })
            .tube(0xff6a30, 0, 4.4, 0, 7.1, 0.7, 7.1, { glow: 2, sides: 18 })
            .dome(0x4a4448, 0, 8.4, 0, 7, 4, 7, metal)
          k.curve(
            0x6a4a3a,
            [
              [3, 7, 0],
              [7, 8, 0],
              [10, 3, 0],
              [12, -1, 0],
            ],
            [0.6, 0.6],
            metal,
          )
        })
      k.at(0, 0, 0, 0, () => hutLab(k, r, 'morrow'))
      egg(
        k,
        7,
        0,
        -6,
        'egg:tapper',
        'Press the big red button',
        'A calm voice: "Thank you for participating in the button census." Nothing else happens. Probably.',
      )
      for (let i = 0; i < 6; i++) k.post('folk', -12 + i * 5, -9, i)
      k.at(-14, 0, -14, 0, () => speederPark(k, styles.morrow, 'speeder', 1))
    },
    deserters: (k, r) =>
      camp(k, r, 'morrow', [
        'deserter',
        'Read the unsent letter',
        '"Dear mother, the food is bad and the volcano is worse, but the bots have learned to dance and that helps."',
      ]),
    vents(k) {
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4,
          d = 9 + i * 2.6,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d,
          y = k.ground(x, z),
          h = 2 + (i % 4)
        k.tube(0x2f292c, x, y + h / 2 - 0.3, z, 4, h, 4, {
          rough: 0.9,
          top: 0.26,
          solid: true,
          sides: 9,
        }).tube(0xff7a30, x, y + h - 0.35, z, 1.5, 0.2, 1.5, { glow: 3.2 })
        if (i % 5 === 0) k.lamp(x, y + h + 1, z, 0xff7a30, 1.4)
      }
      egg(
        k,
        0,
        k.ground(0, 0),
        0,
        'egg:vents',
        'Breathe with the field',
        'In. Out. In. The ground rises and falls with you. After a while you cannot tell who started.',
      )
    },
  },
  hyoth: {
    sleeper(k) {
      // A machine the size of a hill, asleep under the glacier. One eye still glows.
      const c = 0x7d8890,
        c2 = 0x59636b,
        ice = 0xbfe3f7,
        f: Fin = { rough: 0.45, metal: 0.55, bevel: 0.25 },
        G = (x: number, z: number) => k.ground(x, z)
      k.tilt(0, 14, 8, 0.16, 0.1, 0.22, () => {
        k.box(c, 0, 0, 0, 34, 30, 34, { ...f, bevel: 0.8 })
          .tube(c, 0, 15, 0, 33, 7, 33, { ...f, top: 0.34, sides: 20 })
          .box(c2, 0, -6, -17.6, 22, 11, 2.4, f)
        for (let i = 0; i < 6; i++) k.box(0x20262b, -8 + i * 3.2, -6, -19, 1.5, 9, 0.5, { rough: 0.6 })
        for (const a of [-1, 1])
          k.tube(c2, a * 8.5, 5.5, -16.6, 10, 2.4, 10, { ...f, rot: [Math.PI / 2, 0, 0], sides: 24 }).tube(
            0x0f1418,
            a * 8.5,
            5.5,
            -17.9,
            7.4,
            0.6,
            7.4,
            { rough: 0.15, rot: [Math.PI / 2, 0, 0], sides: 24 },
          )
        k.tube(0x6fe0ff, 8.5, 5.5, -18.4, 3.6, 0.5, 3.6, {
          glow: 3.4,
          rot: [Math.PI / 2, 0, 0],
          sides: 20,
        }).tube(0x1f3a44, -8.5, 5.5, -18.4, 3.6, 0.5, 3.6, {
          rough: 0.2,
          rot: [Math.PI / 2, 0, 0],
          sides: 20,
        })
        for (const a of [-1, 1])
          k.tube(c2, a * 18.4, 1, 0, 15, 4, 15, { ...f, rot: [0, 0, Math.PI / 2], sides: 22 })
            .tube(c, a * 21, 1, 0, 8, 2, 8, { ...f, rot: [0, 0, Math.PI / 2], sides: 18 })
            .limb(c2, [a * 11, 17, 6], [a * 15, 36 - (a > 0 ? 12 : 0), 9], 1.1, 0.4, metal)
        k.box(0x9a3b2a, 0, 13.4, -17.2, 12, 1.5, 0.6, f)
      })
      // Ice and snow packed around the head, with a crack that leads inside.
      for (let i = 0; i < 15; i++) {
        const a = i * 0.42 - 2.9,
          d = 27 + (i % 3) * 4,
          x = Math.sin(a) * d,
          z = 8 + Math.cos(a) * d
        if (Math.abs(x) < 8 && z < 0) continue
        k.gem(ice, x, G(x, z) + 2, z, 13, 9 + (i % 4) * 4, 12, { rough: 0.18, solid: true })
      }
      for (const a of [-1, 1]) k.block(a * 11.4, 8, -2, 30, { w: 12, d: 34 })
      k.block(0, 21, -2, 30, { w: 12, d: 8 }).block(0, 6, 7.5, 30, { w: 12, d: 30 })
      k.at(0, 0, 6, 0, () => {
        k.box(0x2a3036, 0, 0.1, 0, 10.6, 0.4, 24, { ...metal, solid: true })
        for (const a of [-1, 1])
          for (let i = 0; i < 5; i++)
            k.box(c2, a * 5.2, 3.6, -9 + i * 4.4, 0.5, 7.4, 3.6, f).box(
              i % 2 ? 0x6fe0ff : 0xffb060,
              a * 4.9,
              3,
              -9 + i * 4.4,
              0.2,
              0.4,
              2,
              { glow: 1.8 },
            )
        k.tube(c2, 0, 2, 8, 4, 4, 4, { ...f, solid: true, sides: 10 })
          .ball(0x6fe0ff, 0, 5, 8, 3, 3, 3, { glow: 2.6 })
          .lamp(0, 5, 5, 0x6fe0ff, 2.4)
        egg(
          k,
          0,
          0.3,
          4.6,
          'egg:sleeper',
          'Whisper "wake up"',
          'The floor warms under your boots. A voice as big as weather: "FIVE MORE CENTURIES."',
        )
        relic(k, 3.4, 0.3, 9.4, 'hyoth:0')
      })
      // One hand breaks the surface.
      k.at(-52, G(-52, -18), -18, 0.6, () => {
        k.ball(c, 0, 1, 0, 17, 9, 15, { ...f, solid: true })
        for (let i = 0; i < 4; i++) {
          const x = (i - 1.5) * 4.3
          k.limb(c2, [x, 3, -6], [x * 1.1, 9 - Math.abs(i - 1.5) * 1.2, -11], 1.9, 1.7, f)
            .limb(c, [x * 1.1, 9 - Math.abs(i - 1.5) * 1.2, -11], [x * 1.15, 4, -17], 1.6, 1.3, f)
            .limb(c2, [x * 1.15, 4, -17], [x * 1.1, -1, -19], 1.2, 0.8, f)
            .block(x * 1.1, -14, -1, 6, { w: 3.4, d: 9 })
        }
        k.limb(c2, [-8, 2, 1], [-13, 4, -5], 2, 1.6, f).limb(c, [-13, 4, -5], [-13, -1, -10], 1.5, 1, f)
        egg(
          k,
          0,
          -0.1,
          -23,
          'secret:hand',
          'Give it a fist bump',
          'One finger twitches. Snow slides off a knuckle the size of a speeder. Respect.',
          'secret',
        )
      })
      for (let i = 0; i < 5; i++) k.post('post', -14 + i * 7, -32, i)
    },
    choir(k) {
      const ice = 0xbfe3f7,
        ice2 = 0x8fc4e6,
        f: Fin = { rough: 0.14 }
      for (let i = 0; i < 11; i++) {
        const a = i * 0.48 - 2.4,
          x = Math.sin(a) * 25,
          z = Math.cos(a) * 25,
          h = 10 + ((i * 5) % 7) * 2.6
        k.tube(i % 2 ? ice : ice2, x, h / 2 - 1, z, 3.4, h, 3.4, { ...f, top: 0.3, solid: true, sides: 6 })
          .cone(ice, x, h + 0.9, z, 2, 4, 2, { ...f, sides: 6 })
          .tube(0x6fe0ff, x, h * 0.4, z, 2.6, 0.3, 2.6, { glow: 1.4, sides: 6 })
      }
      k.tube(0x9ab4c4, 0, 0.3, 0, 22, 0.8, 22, { rough: 0.3, solid: true, sides: 11 })
        .gem(0x9fe8ff, 0, 4, 0, 3, 5, 3, { glow: 1.1, rough: 0.05, solid: true })
        .lamp(0, 4, 0, 0x6fe0ff, 2)
      for (const [x, z, y] of [
        [-14, 10, 9],
        [0, 15, 11],
        [14, 10, 9],
      ])
        k.curve(
          ice,
          [
            [x - 9, 0, z],
            [x - 6, y, z + 1],
            [x + 6, y, z - 1],
            [x + 9, 0, z],
          ],
          [1.4, 1, 1, 1.4],
          { ...f, seg: 7 },
        )
          .block(x - 9, z, -1, 5, { r: 1.2 })
          .block(x + 9, z, -1, 5, { r: 1.2 })
      egg(
        k,
        0,
        0.75,
        -4.6,
        'egg:choir',
        'Sing one note',
        'Eleven pillars answer with eleven notes. The chord is beautiful. The twelfth note comes from under the ice.',
      )
      relic(k, 0, k.ground(0, 30), 31, 'hyoth:1')
    },
    vigil: (k, r) =>
      wreck(k, r, {
        plate: 0xc9d0d5,
        plate2: 0x94a0aa,
        stripe: 0x2f5f9a,
        len: 86,
        style: 'spine',
        pid: 'hyoth',
        n: 2,
        text: [
          'Thaw the message log',
          '"Tell them we kept the lights on." The reactor is cold. The lights are on.',
          '',
        ],
      }),
    mirror(k, r) {
      // A frozen lake with something large and patient below the surface.
      k.curve(
        0x27485e,
        [
          [-60, -0.8, 30],
          [-20, -0.5, 10],
          [25, -0.5, 22],
          [64, -0.8, 0],
        ],
        [3, 8, 7, 1],
        { rough: 0.6, flat: 0.05, seg: 10 },
      )
      k.at(66, k.ground(66, -52), -52, 0.9, () => {
        room(k, 7, 6, 3, styles.hyoth.skin, [{ side: 0 }])
        furnish(k, 'home', 6.4, 5.4, styles.hyoth, r)
      })
      k.tube(0x0f2a3a, 30, 0.06, -20, 2.6, 0.1, 2.6, { rough: 0.05 })
        .ring(0xe6f2f8, 30, 0.1, -20, 1.4, 0.2, { rough: 0.8, rot: [Math.PI / 2, 0, 0] })
        .box(colors.wood, 31.6, 0.3, -18.4, 0.6, 0.6, 0.6, { rough: 0.9, solid: true })
        .limb(colors.wood, [31.4, 0.5, -18.6], [30.2, 1.4, -19.8], 0.03, 0.02, { rough: 0.9, plain: true })
      egg(
        k,
        32.6,
        0,
        -20,
        'egg:lake',
        'Check the fishing line',
        'Something has tied a neat bow in it. Attached: one fish, gift-wrapped in kelp.',
      )
      egg(
        k,
        -8,
        0,
        12,
        'lore:lake',
        'Look down through the ice',
        'An eye opens under your boots. It is wider than the lake house. It closes again, slowly, as if it has seen better.',
        'lore',
      )
      k.at(74, k.ground(74, -34), -34, 0.4, () => speederPark(k, styles.hyoth, 'speeder', 1))
    },
    poles: (k, r) =>
      camp(k, r, 'hyoth', [
        'cocoa',
        'Share the cocoa',
        'You take a sip. A trapper you have never met nods once. You are family now.',
      ]),
    white(k) {
      for (let i = 0; i < 13; i++) {
        const a = i * 0.5,
          d = 22 + (i % 4) * 9,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d
        k.gem(i % 2 ? 0xcfe8f5 : 0xa5cfe6, x, k.ground(x, z) + 2.4, z, 8, 9 + (i % 3) * 4, 8, {
          rough: 0.2,
          solid: true,
        })
      }
      egg(
        k,
        0,
        k.ground(0, 0),
        0,
        'egg:white',
        'Follow the small tracks',
        'They circle the den, circle you, and end at your own boots. Something small giggles behind you.',
      )
    },
    weather(k, r) {
      k.at(0, 0, 0, 0.3, () => hutLab(k, r, 'hyoth'))
      for (let i = 0; i < 3; i++)
        k.at(-12 + i * 12, 0, 13, 0, () => {
          k.tube(colors.steel, 0, 4, 0, 0.3, 9, 0.3, { ...metal, solid: true })
          for (let j = 0; j < 3; j++)
            k.at(0, 8.4, 0, j * 2.09, () =>
              k
                .limb(colors.steel, [0, 0, 0], [0, 0, -1.4], 0.05, 0.05, { ...metal, plain: true })
                .ball(0xd9772f, 0, 0, -1.5, 0.6, 0.6, 0.6, { rough: 0.5 }),
            )
        })
      egg(k, 7, 0, -7, 'egg:weather', "Read tomorrow's forecast", 'Snow. Snow. Snow. Visitors. Snow.')
      for (let i = 0; i < 4; i++) k.post('post', Math.cos(i * 1.6) * 11, Math.sin(i * 1.6) * 11, i)
    },
  },
}
function vaporator(k: Kit) {
  k.tube(0x9a8f80, 0, 0.3, 0, 1.6, 0.7, 1.6, { ...metal, solid: true, sides: 10 }).tube(
    0xb5aa9a,
    0,
    3,
    0,
    0.5,
    5.6,
    0.5,
    { ...metal, solid: true },
  )
  for (let i = 0; i < 4; i++) k.tube(0x8a7f70, 0, 1.8 + i * 1, 0, 1.1 - i * 0.14, 0.34, 1.1 - i * 0.14, metal)
  k.fine(() => {
    for (let i = 0; i < 3; i++)
      k.at(0, 4.8, 0, i * 2.09, () => k.box(0x8a7f70, 0, 0, -0.6, 0.1, 1.2, 0.6, metal))
    k.ball(0xffb060, 0, 5.9, 0, 0.2, 0.2, 0.2, { glow: 3 })
  })
}
