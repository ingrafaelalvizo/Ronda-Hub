// The generated facility interior. One merged mesh per room, plus doors that move and lights that flicker.
import * as T from 'three'
import { rng } from '../common/net'
import { moods } from './biomes'
import { Clay, clayMaterial, solid, type Finish } from './clay'
import { cell, chasmHalf, type Level } from './ground'
import { shaft } from './giants'
import type { Glow } from './surface'

export type Indoor = {
  root: T.Group
  clusters: T.Group[]
  glows: Glow[]
  doors: T.Object3D[]
  lamps: { mat: T.MeshBasicMaterial; hue: T.Color; room: number }[] // everything that shines in a room
  shafts: { mesh: ReturnType<typeof shaft>; room: number }[]
  beacons: { g: T.Object3D; room: number }[]
  spin: T.Object3D[]
}
// Stencil lettering from flat bars, the kind sprayed on a bulkhead.
const bars: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abged',
  '3': 'abgcd',
  '4': 'fgbc',
  '5': 'afgcd',
  '6': 'afgedc',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  A: 'abcefg',
  B: 'abcdefg',
  C: 'afed',
  E: 'afged',
  F: 'afge',
  H: 'fbgec',
  L: 'fed',
  P: 'abfge',
  '-': 'g',
}
export function stencil(
  c: Clay,
  text: string,
  x: number,
  y: number,
  z: number,
  h: number,
  color: number,
  glow = 0,
) {
  const w = h * 0.52,
    t = h * 0.15,
    o: Finish = { rough: 0.9, glow, bevel: 0 }
  ;[...text].forEach((ch, i) => {
    const cx = x - (i - (text.length - 1) / 2) * h * 0.8
    for (const k of bars[ch] ?? '')
      if (k === 'a' || k === 'd' || k === 'g')
        c.box(color, cx, y + (k === 'a' ? h / 2 : k === 'd' ? -h / 2 : 0), z, w * 0.86, t, 0.012, o)
      else
        c.box(
          color,
          cx + (k === 'b' || k === 'c' ? -w / 2 : w / 2),
          y + (k === 'b' || k === 'f' ? h / 4 : -h / 4),
          z,
          t,
          h * 0.4,
          0.012,
          o,
        )
  })
}
// Slanted warning tape on the face of a bar. Runs along x, or up the bar when `up` is set.
export function hazard(c: Clay, x: number, y: number, z: number, length: number, wide: number, up = false) {
  c.box(0x17181b, x, y, z, up ? wide : length, up ? length : wide, 0.012, { rough: 0.9, bevel: 0 })
  const n = Math.max(2, Math.round(length / (wide * 1.5)))
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n - 0.5) * length * 0.95
    c.box(
      0xd69b23,
      x + (up ? 0 : u),
      y + (up ? u : 0),
      z,
      up ? wide : wide * 0.5,
      up ? wide * 0.5 : wide,
      0.022,
      {
        rough: 0.85,
        bevel: 0,
        rot: [0, 0, up ? 0.42 : 0],
      },
    )
  }
}
export function indoor(lv: Level): Indoor {
  const o: Indoor = {
      root: new T.Group(),
      clusters: lv.rooms.map(() => new T.Group()),
      glows: [],
      doors: [],
      lamps: [],
      shafts: [],
      beacons: [],
      spin: [],
    },
    mood = moods[lv.biome],
    b = lv.biome,
    organic = b === 'bones' || b === 'flesh',
    r = rng(lv.seed + 99)
  const wallMat = clayMaterial({
      panels: !organic,
      coat: mood.coat,
      coatAmount: b === 'frost' ? 0.5 : 0.42,
      detail: 1.04,
      wear: organic ? 0.2 : 1,
    }),
    propMat = clayMaterial({
      coat: mood.coat,
      coatAmount: 0.47,
      detail: 0.96,
      wear: organic ? 0.25 : 0.87,
    })
  const steel: Finish = { metal: 0.6, rough: 0.5 },
    s: Finish = {
      metal: b === 'jungle' || organic ? 0 : 0.25,
      rough: b === 'flesh' ? 0.42 : b === 'void' ? 0.35 : 0.75,
    }
  o.root.add(...o.clusters)
  const walls = lv.rooms.map(() => new Clay()),
    decor = lv.rooms.map(() => new Clay()),
    neon = lv.rooms.map(() => new Clay()),
    hues = lv.rooms.map((q) => (q.light === 'red' ? 0xff2a18 : [0xffb56e, 0xc4dcff, mood.lamp][q.tone]))
  const room = (x: number, z: number) => {
    let best = 0,
      d = Infinity
    lv.rooms.forEach((q, i) => {
      const k = Math.max(Math.abs(q.x - x), Math.abs(q.z - z))
      if (k < d) {
        d = k
        best = i
      }
    })
    return best
  }
  for (const box of lv.ground.boxes) {
    if (box.x < 220 || !box.look || box.look === 'none' || box.look === 'door') continue
    // Clay coordinates are relative to the room floor. Shared wall segments
    // may lie on the upper or lower landing of the adjacent stairwell.
    const n = room(box.x, box.z),
      q = { ...box, y: box.y - lv.rooms[n].y },
      c = walls[n],
      f = decor[n],
      y0 = q.y - q.h / 2
    if (q.look === 'wall') {
      c.box(mood.wall, q.x, q.y, q.z, q.w, q.h, q.d, { ...s, bevel: 0.02 })
      // Skirting and a colored rail.
      if (y0 === 0 && Math.max(q.w, q.d) > 1.5) {
        const w = q.w > q.d ? q.w : q.w + 0.12,
          d = q.w > q.d ? q.d + 0.12 : q.d
        c.box(mood.trim, q.x, 0.17, q.z, w - 0.02, 0.34, d - 0.02, { ...s, bevel: 0.03 })
        if (!organic) c.box(mood.trim, q.x, 2.95, q.z, w - 0.02, 0.16, d - 0.02, { ...s, bevel: 0.03 })
      }
    } else if (q.look === 'block' || q.look === 'pillar') {
      c.box(mood.wall, q.x, q.y, q.z, q.w, q.h, q.d, { ...s, bevel: 0.08 })
      c.box(mood.trim, q.x, 0.2, q.z, q.w + 0.14, 0.4, q.d + 0.14, { ...s, bevel: 0.05 })
      if (q.look === 'pillar') {
        c.box(mood.trim, q.x, 3.3, q.z, q.w + 0.2, 0.3, q.d + 0.2, { ...s, bevel: 0.05 })
        neon[n].box(0x8a8a8a, q.x, 1.9, q.z, q.w + 0.03, 0.05, q.d + 0.03, { bevel: 0 })
      }
    } else if (q.look === 'ceiling') {
      c.box(mood.ceil, q.x, y0 + 0.2, q.z, q.w, 0.4, q.d, { ...s, rough: 0.9 })
    } else if (q.look === 'shelf') {
      for (const k of [-1, 1])
        for (const j of [-1, 1])
          f.box(
            0x4b5160,
            q.x + (k * q.w) / 2 - k * 0.05,
            1.15,
            q.z + (j * q.d) / 2 - j * 0.05,
            0.08,
            2.3,
            0.08,
            steel,
          )
      for (let i = 0; i < 4; i++) {
        f.box(0x6a707c, q.x, 0.18 + i * 0.68, q.z, q.w, 0.06, q.d, steel)
        for (let k = 0; k < 4 && i < 3; k++)
          if (r() < 0.75)
            f.box(
              [0x8a6a45, 0x5a6a78, 0x9c4a34, 0x6f7a58, mood.trim][Math.floor(r() * 5)],
              q.x - 1.1 + k * 0.72,
              0.42 + i * 0.68,
              q.z + (r() - 0.5) * 0.3,
              0.3 + r() * 0.3,
              0.26 + r() * 0.24,
              0.4 + r() * 0.2,
              { rough: 0.8, rot: [0, (r() - 0.5) * 0.5, 0] },
            )
      }
    } else if (q.look === 'crate') {
      f.box(0x7a5c3c, q.x, q.y, q.z, q.w, q.h, q.d, { rough: 0.85, bevel: 0.05 })
      for (const k of [-1, 1])
        f.box(0x4b5160, q.x + k * q.w * 0.32, q.y, q.z, 0.1, q.h + 0.04, q.d + 0.04, steel)
      f.box(0xd9b23c, q.x, q.y + 0.1, q.z - q.d / 2 - 0.01, 0.4, 0.1, 0.02, { rough: 0.8 })
    } else if (q.look === 'machine') {
      // Humming reactor with a rotating core.
      f.tube(0x3f4652, q.x, 0.35, q.z, q.w + 0.2, 0.7, q.d + 0.2, { ...steel, sides: 16 })
      f.tube(mood.trim, q.x, 1.75, q.z, q.w - 0.8, 2.2, q.d - 0.8, { ...steel, sides: 16 })
      f.tube(0x3f4652, q.x, 3.1, q.z, q.w, 0.6, q.d, { ...steel, sides: 16 })
      f.tube(0x5a6270, q.x, 4.6, q.z, 1.3, 2.6, 1.3, { ...steel, sides: 12 })
      for (let i = 0; i < 8; i++) {
        const a = i * 0.785
        neon[n].box(0xd0d0d0, q.x + Math.cos(a) * 1.22, 1.75, q.z + Math.sin(a) * 1.22, 0.1, 1.5, 0.3, {
          rot: [0, -a, 0],
        })
        if (i % 2)
          f.limb(
            0x6d7480,
            [q.x + Math.cos(a) * 1.3, 0.5, q.z + Math.sin(a) * 1.3],
            [q.x + Math.cos(a) * 1.3, 3, q.z + Math.sin(a) * 1.3],
            0.08,
            0.08,
            steel,
          )
      }
      const ring = new T.Group()
      ring.position.set(q.x, lv.rooms[n].y + 3.6, q.z)
      solid(
        ring,
        new Clay()
          .ring(0x8d939f, 0, 0, 0, 1.15, 0.05, { ...steel, rot: [Math.PI / 2, 0, 0] })
          .box(0x8d939f, 1.15, 0, 0, 0.3, 0.2, 0.3, steel)
          .box(0x8d939f, -1.15, 0, 0, 0.3, 0.2, 0.3, steel),
        propMat,
        false,
      )
      o.root.add(ring)
      o.spin.push(ring)
      o.glows.push({ x: q.x, y: 2, z: q.z - 2.4, color: hues[n], power: 9, range: 9, room: n, wired: true })
    } else if (q.look === 'bed') {
      // A steel table with straps. Some still have a shape under the sheet.
      f.box(0x59626a, q.x, 0.6, q.z, q.w, 0.07, q.d, steel)
      f.box(0x2b2f34, q.x, 0.67, q.z, q.w - 0.1, 0.09, q.d - 0.1, { rough: 0.9, bevel: 0.03 })
      for (const k of [-1, 1])
        for (const j of [-1, 1])
          f.tube(
            0x59626a,
            q.x + k * (q.w / 2 - 0.12),
            0.29,
            q.z + j * (q.d / 2 - 0.1),
            0.05,
            0.58,
            0.05,
            steel,
          )
      f.limb(0x59626a, [q.x - 1, 0.6, q.z + 0.4], [q.x - 1, 1.9, q.z + 0.4], 0.018, 0.018, steel)
      f.box(0x6a1f1c, q.x - 1, 1.75, q.z + 0.4, 0.16, 0.24, 0.06, { rough: 0.3 })
      if (r() < 0.55) {
        const cloth: Finish = { rough: 1 }
        f.ball(0x9d9a8e, q.x - 0.74, 0.82, q.z, 0.34, 0.3, 0.3, cloth)
        f.ball(0x96938a, q.x - 0.2, 0.84, q.z, 0.95, 0.36, 0.56, cloth)
        f.ball(0x8f8c82, q.x + 0.5, 0.79, q.z, 1.05, 0.24, 0.46, cloth)
        f.ball(0x8f8c82, q.x + 0.93, 0.84, q.z, 0.2, 0.3, 0.34, cloth)
        f.ball(0x5a1714, q.x - 0.25, 0.95, q.z - 0.05, 0.44, 0.17, 0.3, cloth)
        f.limb(0x8b7768, [q.x - 0.3, 0.72, q.z - 0.46], [q.x - 0.1, 0.3, q.z - 0.56], 0.04, 0.03, cloth)
      } else
        for (const k of [-0.5, 0, 0.5])
          f.box(0x3b2a1d, q.x + k, 0.72, q.z, 0.08, 0.05, q.d + 0.03, { rough: 0.9 })
    } else if (q.look === 'tank') {
      // Specimen tube. Something folded hangs in the liquid.
      const lit = r() < 0.6,
        broken = !lit && r() < 0.5
      f.tube(0x394048, q.x, 0.22, q.z, 1.4, 0.44, 1.4, { ...steel, sides: 18 })
      f.tube(0x394048, q.x, 2.84, q.z, 1.4, 0.4, 1.4, { ...steel, sides: 18 })
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + 0.785
        f.tube(0x59626a, q.x + Math.cos(a) * 0.6, 1.52, q.z + Math.sin(a) * 0.6, 0.07, 2.3, 0.07, steel)
      }
      if (broken) {
        for (let i = 0; i < 9; i++) {
          const a = i * 0.7
          f.box(
            0x52706c,
            q.x + Math.cos(a) * 0.53,
            0.52 + r() * 0.25,
            q.z + Math.sin(a) * 0.53,
            0.02,
            0.3 + r() * 0.5,
            0.3,
            {
              rough: 0.06,
              rot: [0, -a, r() * 0.3],
            },
          )
        }
        f.ball(0x1f3a30, q.x, 0.02, q.z - 1, 2.1, 0.03, 1.5, { rough: 0.05 })
      } else {
        f.tube(lit ? 0x2c6b58 : 0x16241f, q.x, 1.54, q.z, 1.06, 2.2, 1.06, {
          sides: 20,
          rough: 0.06,
          glow: lit ? 0.22 : 0,
          bevel: 0.01,
        })
        // The shape presses against the glass.
        const pale = lit ? 0x0c1f19 : 0x0a0f0d,
          g: Finish = { rough: 0.5 },
          a = r() * 6.28
        f.at(q.x, 1.5, q.z, 0, a, 0, () => {
          f.ball(pale, 0, 0.52, -0.43, 0.34, 0.42, 0.22, g)
          f.ball(pale, 0, 0.02, -0.4, 0.46, 0.66, 0.26, g)
          for (const k of [-1, 1]) {
            f.limb(pale, [k * 0.2, 0.22, -0.44], [k * 0.3, -0.25, -0.44], 0.05, 0.035, g)
            f.limb(pale, [k * 0.3, -0.25, -0.44], [k * 0.14, 0.34, -0.5], 0.035, 0.03, g)
            f.limb(pale, [k * 0.13, -0.3, -0.42], [k * 0.22, -0.9, -0.44], 0.06, 0.03, g)
          }
        })
        if (lit) o.glows.push({ x: q.x, y: 1.6, z: q.z, color: 0x58d8a8, power: 1.5, range: 4.6, room: n })
      }
    } else if (q.look === 'nest') {
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7,
          d = i ? 0.7 : 0
        f.ball(
          i % 2 ? 0x7d6a58 : 0x8f5a5e,
          q.x + Math.cos(a) * d,
          0.3,
          q.z + Math.sin(a) * d,
          0.85,
          0.8,
          0.85,
          { rough: 0.35 },
        )
        f.ball(0xb8ff7a, q.x + Math.cos(a) * d * 1.1, 0.62, q.z + Math.sin(a) * d * 1.1, 0.22, 0.26, 0.22, {
          glow: 0.5,
        })
      }
      for (let i = 0; i < 6; i++)
        f.limb(0x6a4a4e, [q.x, 0.5, q.z], [q.x + Math.cos(i) * 2, 0.02, q.z + Math.sin(i) * 2], 0.13, 0.03, {
          rough: 0.4,
        })
      o.glows.push({ x: q.x, y: 1.2, z: q.z, color: 0xa8ff6a, power: 1.6, range: 5, room: n })
    } else if (q.look === 'altar') {
      f.tube(mood.trim, q.x, 0.25, q.z, 2.9, 0.5, 2.9, { ...s, sides: 8 })
      f.tube(mood.wall, q.x, 0.4, q.z, 2.3, 0.22, 2.3, { ...s, sides: 8 })
      f.ring(0xffd85c, q.x, 0.52, q.z, 1.0, 0.04, { glow: 2.4, rot: [Math.PI / 2, 0, 0] })
      for (let i = 0; i < 4; i++)
        f.box(
          mood.wall,
          q.x + Math.cos(i * 1.571 + 0.785) * 3.4,
          1.3,
          q.z + Math.sin(i * 1.571 + 0.785) * 3.4,
          0.5,
          2.6,
          0.5,
          { ...s, bevel: 0.08 },
        ).ball(
          0xffd85c,
          q.x + Math.cos(i * 1.571 + 0.785) * 3.4,
          2.8,
          q.z + Math.sin(i * 1.571 + 0.785) * 3.4,
          0.34,
          0.34,
          0.34,
          { glow: 2.4 },
        )
      o.glows.push({ x: q.x, y: 2.8, z: q.z, color: 0xffd85c, power: 7, range: 9, room: n })
    }
  }
  // Every room gets its own lamps: warm shades, cool tubes, a dangling tube, red beacons or nothing that works.
  function fixture(n: number) {
    const a = lv.rooms[n],
      f = decor[n],
      g = neon[n],
      off = a.type === 'machine' ? 3.6 : 0,
      x = a.x + off,
      z = a.z,
      top = a.tall,
      hue = hues[n],
      turn = r() < 0.5
    const cone = (y: number, near: number, far: number, power: number, px = x, pz = z) => {
      const m = shaft(hue, near, far, y - 0.1, power)
      m.position.set(px, a.y + y, pz)
      o.clusters[n].add(m)
      o.shafts.push({ mesh: m, room: n })
    }
    const lamp = (y: number, power: number, range: number, px = x, pz = z) =>
      o.glows.push({
        x: px,
        y,
        z: pz,
        color: hue,
        room: n,
        wired: true,
        power: power * (a.type === 'hall' ? 0.58 : a.type === 'start' ? 1 : 0.85),
        range: range * (a.type === 'hall' ? 0.55 : a.type === 'start' ? 1 : 0.8),
      })
    const tube = (px: number, pz: number, tilt = 0) =>
      f.at(px, top - 0.12, pz, 0, turn ? Math.PI / 2 : 0, 0, () => {
        f.box(0x3a3f4a, 0, 0, 0, 1.9, 0.12, 0.36, steel)
        const y = tilt ? -0.62 : -0.1
        if (tilt)
          f.limb(0x2b303a, [-0.8, 0, 0], [-0.8, -0.12, 0], 0.02)
            .limb(0x2b303a, [0.75, 0, 0.05], [0.6, -0.5, 0.1], 0.014)
            .limb(0x9a3a2c, [0.6, -0.5, 0.1], [0.72, -1.25, 0.06], 0.012, 0.006)
        f.box(0x5a606b, 0, y + 0.05, 0, 1.6, 0.04, 0.28, { ...steel, rot: [0, 0, tilt] })
        return g.at(px, top - 0.12, pz, 0, turn ? Math.PI / 2 : 0, 0, () =>
          g.box(0xffffff, 0, y, 0, 1.5, 0.06, 0.2, { rot: [0, 0, tilt] }),
        )
      })
    if (a.light === 'on' && a.tone !== 1) {
      const y = Math.min(top - 0.7, 3.1),
        spots = a.type === 'hall' || off ? [0] : [-2.2, 2.2]
      for (const k of spots) {
        const px = turn ? x + k : x,
          pz = turn ? z : z + k
        f.limb(0x1c1e24, [px, top, pz], [px, y + 0.16, pz], 0.014).tube(
          0x2f4a44,
          px,
          y + 0.06,
          pz,
          0.62,
          0.26,
          0.62,
          { top: 0.3, rough: 0.45, metal: 0.4, sides: 20 },
        )
        g.ball(0xffffff, px, y - 0.05, pz, 0.2, 0.2, 0.2)
        cone(y - 0.06, 0.24, 1.9, 0.2, px, pz)
      }
      lamp(y - 0.35, 26, 13)
    } else if (a.light === 'on') {
      const gapv = a.type === 'hall' || off ? [0] : [-1.9, 1.9]
      for (const k of gapv) tube(turn ? x : x + k, turn ? z + k : z)
      cone(top - 0.26, 0.8, 2.6, 0.14)
      lamp(top - 0.7, 26, 14)
    } else if (a.light === 'flicker') {
      tube(x, z, 0.62)
      cone(top - 0.7, 0.5, 1.8, 0.2)
      lamp(top - 1.1, 13, 11)
    } else if (a.light === 'red') {
      // Rotating beacon in a cage plus floor markers.
      f.tube(0x3a3f4a, x, top - 0.08, z, 0.44, 0.16, 0.44, steel)
      for (let i = 0; i < 6; i++)
        f.limb(
          0x6d7480,
          [x + Math.cos(i * 1.047) * 0.19, top - 0.1, z + Math.sin(i * 1.047) * 0.19],
          [x + Math.cos(i * 1.047) * 0.13, top - 0.46, z + Math.sin(i * 1.047) * 0.13],
          0.012,
          0.012,
          steel,
        )
      g.ball(0xffffff, x, top - 0.28, z, 0.22, 0.3, 0.22)
      const head = new T.Group()
      head.position.set(x, a.y + top - 0.28, z)
      for (const s of [-1, 1]) {
        const m = shaft(hue, 0.1, 1.5, 6.4, 0.5)
        m.rotation.z = s * 1.35
        head.add(m)
        o.shafts.push({ mesh: m, room: n })
      }
      o.clusters[n].add(head)
      o.beacons.push({ g: head, room: n })
      lamp(top - 0.75, 10, 12)
    } else {
      f.box(0x3a3f4a, x, top - 0.12, z, 1.8, 0.14, 0.4, steel).box(
        0x1a1c21,
        x,
        top - 0.2,
        z,
        1.5,
        0.05,
        0.24,
        { rough: 0.3 },
      )
      if (r() < 0.6) f.limb(0x2b303a, [x + 0.5, top - 0.2, z], [x + 0.62, top - 1.1, z + 0.1], 0.014, 0.008)
    }
    // Lit rooms also have a wall lamp or two, which leaves pools of light at the edges.
    if (a.light !== 'on') return
    for (const [dx, dz] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ]
      .sort(() => r() - 0.5)
      .slice(0, 2)) {
      const u = (r() < 0.5 ? -1 : 1) * 3.6,
        px = a.x + (dx ? dx * (cell / 2 - 0.36) : u),
        pz = a.z + (dz ? dz * (cell / 2 - 0.36) : u)
      if (
        a.type === 'hall' ||
        !lv.ground.hit(px + dx * 0.36, a.y + 2, pz + dz * 0.36, 0.1, 0.5, 0.1) ||
        lv.caches.some((q) => q.kind === 'locker' && Math.hypot(q.x - px, q.z - pz) < 1.1)
      )
        continue
      f.box(0x3a3f4a, px, 2.35, pz, dx ? 0.12 : 0.34, 0.46, dx ? 0.34 : 0.12, { ...steel, bevel: 0.03 })
      g.box(0xffffff, px - dx * 0.08, 2.35, pz - dz * 0.08, dx ? 0.08 : 0.22, 0.32, dx ? 0.22 : 0.08, {
        bevel: 0.03,
      })
      lamp(2.35, 7, 7, px - dx * 0.5, pz - dz * 0.5)
    }
  }
  // Steel treads ride the same four-metre decline as the collision surface.
  // Amber marks the descent, green marks the way back to the entrance.
  function stairs(n: number) {
    const a = lv.rooms[n],
      c = walls[n],
      f = decor[n]
    const amber = 0xffba52,
      green = 0x43ffa3
    for (let k = 0; k < 20; k++) {
      const y = 1.9 - k * 0.2,
        z = a.z - 3.8 + k * 0.4
      c.box(mood.floor, a.x, y - 0.13, z, 3.6, 0.26, 0.4, { ...steel, bevel: 0.012 })
      f.box(mood.trim, a.x, y, z + 0.16, 3.5, 0.012, 0.065, steel)
      for (const side of [-1, 1]) {
        f.box(amber, a.x + side * 1.27, y + 0.01, z + 0.16, 0.38, 0.016, 0.055, { glow: 0.9 })
        f.box(green, a.x + side * 1.27, y - 0.1, z + 0.2, 0.38, 0.048, 0.018, { glow: 0.65 })
      }
    }
    for (const side of [-1, 1]) {
      const x = a.x + side * 1.56
      f.limb(0x92a0ac, [x, 3, a.z - 4], [x, -1, a.z + 4], 0.065, 0.065, steel)
      for (let k = -2; k <= 2; k++) {
        const z = a.z + k * 2,
          h = -k
        f.tube(mood.trim, x, h + 0.44, z, 0.1, 1.12, 0.1, steel)
        f.box(mood.trim, a.x + side * 1.73, h + 2.05, z, 0.12, 0.28, 0.88, steel)
        f.box(0xa3eaff, a.x + side * 1.66, h + 2.05, z, 0.04, 0.11, 0.68, { glow: 1.8 })
      }
      const y = -2 * side,
        z = a.z + 5 * side
      c.box(mood.floor, a.x, y - 0.1, z, 3.6, 0.2, 2, { ...steel, bevel: 0 })
      for (const k of [-1, 1]) {
        f.box(side < 0 ? amber : green, a.x + k * 0.27, y + 0.018, z, 0.68, 0.025, 0.12, {
          glow: 1.2,
          rot: [0, -k * side * 0.54, 0],
        })
      }
      o.glows.push({ x: a.x, y: y + 1.7, z: z - side * 1.8, color: 0x9cdfff, power: 12, range: 8, room: n })
    }
    // Cover the extra height above the lower lintel.
    c.box(mood.wall, a.x, 5.1, a.z + cell / 2, 3.8, 1.5, 0.5, s)
  }
  // Pipes, grilles and floor markings near the entrance. The farther down, the more something has happened here.
  const blood = b === 'void' ? 0x0d0f16 : 0x3d0d0b
  function dress(n: number) {
    const a = lv.rooms[n],
      f = decor[n],
      h = cell / 2 - 0.26,
      deep = Math.min(1, (a.level - 1) / 3 + a.depth * 0.02),
      clear = (x: number, z: number, k: number) =>
        !lv.ground.chasmAt(x, z, k) && !lv.ground.hit(x, a.y, z, k, 1, 0.1)
    const walls4 = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
    // Solid stretch of wall at offset u, and free of furniture.
    const bare = (dx: number, dz: number, u: number, y = 1.5) => {
      const x = a.x + dx * (cell / 2) + (dx ? 0 : u),
        z = a.z + dz * (cell / 2) + (dz ? 0 : u)
      return (
        [-0.5, 0.5].every((k) =>
          lv.ground.hit(x + (dx ? 0 : k), a.y + y, z + (dz ? 0 : k), 0.02, 0.2, 0.05),
        ) &&
        !lv.caches.some((q) => q.room === n && Math.hypot(q.x - x, q.z - z) < 1.7) &&
        !(lv.breaker && Math.hypot(lv.breaker.x - x, lv.breaker.z - z) < 1.6)
      )
    }
    const face = (dx: number, dz: number, u: number, draw: () => void) =>
      f.at(
        a.x + dx * h + (dx ? 0 : u),
        0,
        a.z + dz * h + (dz ? 0 : u),
        0,
        Math.atan2(-dx, -dz) + Math.PI,
        0,
        draw,
      )
    if (a.type !== 'hall' && !organic)
      for (const [dx, dz] of walls4) {
        const u = (r() - 0.5) * 7
        if (r() < 0.55 && bare(dx, dz, u))
          face(dx, dz, u, () => {
            const k = r()
            if (k < 0.3) {
              // Return-air grille, sometimes pushed out from behind.
              const bent = r() < 0.3 + deep * 0.5
              f.box(0x0a0b0d, 0, 2.15, 0.01, 1.1, 0.72, 0.03, { rough: 1 })
              if (!bent || r() < 0.5)
                f.at(0, bent ? 1.85 : 2.15, bent ? -0.16 : -0.02, bent ? 0.5 : 0, 0, bent ? 0.2 : 0, () => {
                  for (let i = 0; i < 7; i++)
                    f.box(0x59626a, 0, -0.3 + i * 0.1, 0, 1.08, 0.035, 0.05, { ...steel, rot: [0.5, 0, 0] })
                  for (const q of [-1, 1]) f.box(0x59626a, q * 0.56, 0, 0, 0.06, 0.78, 0.07, steel)
                })
            } else if (k < 0.65) {
              // A bundle of risers with valves.
              for (let i = 0; i < 3; i++) {
                f.tube(
                  [0x6d5a45, 0x59626a, 0x7a3a2c][i],
                  -0.3 + i * 0.3,
                  a.tall / 2,
                  -0.1,
                  0.12 + i * 0.03,
                  a.tall,
                  0.12 + i * 0.03,
                  {
                    ...steel,
                    sides: 10,
                  },
                )
                f.box(0x3a3f4a, -0.3 + i * 0.3, 0.9 + i * 0.5, -0.1, 0.22, 0.07, 0.24, steel)
              }
              f.ring(0x9c2f22, 0.3, 1.4, -0.26, 0.15, 0.022, { rough: 0.7 })
            } else if (k < 0.85) {
              f.box(0x4b525b, 0, 1.55, -0.07, 0.72, 0.95, 0.2, { ...steel, bevel: 0.03 })
              f.box(0x1a1c20, 0.05, 1.72, -0.18, 0.4, 0.26, 0.02, { rough: 0.3 })
              hazard(f, 0, 1.17, -0.18, 0.6, 0.1)
              f.limb(0x1c1e22, [0.2, 1.1, -0.06], [0.24, 0.05, -0.06], 0.02, 0.02)
            } else stencil(f, 'F' + a.level, 0, 2.05, -0.008, 0.8, 0xc9bfa6)
          })
      }
    // Warning lines where a corridor begins, and a drain in the middle.
    if (a.type === 'hall' && !organic) {
      for (const [dx, dz] of walls4)
        if (r() < 0.5 && !lv.ground.hit(a.x + dx * (cell / 2), a.y + 1, a.z + dz * (cell / 2), 0.3, 0.5, 0.1))
          f.at(a.x + dx * 2.2, 0.006, a.z + dz * 2.2, Math.PI / 2, 0, dx ? Math.PI / 2 : 0, () =>
            hazard(f, 0, 0, 0, 3.6, 0.2),
          )
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          f.at(a.x + sx * 2.045, 0, a.z + sz * 3.6, 0, (sx * Math.PI) / 2, 0, () => {
            if (r() < 0.4) stencil(f, 'F' + a.level, 0, 1.75, 0, 0.5, 0xc9bfa6)
            f.box(0x59626a, 0, 2.5, -0.03, 2.9, 0.09, 0.09, steel)
            f.box(0x6d5a45, 0, 2.64, -0.05, 2.9, 0.13, 0.13, steel)
          })
        }
    }
    if (b === 'flesh') {
      // The walls have grown over. Cords cross the ceiling and hang.
      for (let i = 0; i < 9; i++) {
        const [dx, dz] = walls4[i % 4],
          u = (r() - 0.5) * 9
        if (!bare(dx, dz, u)) continue
        face(dx, dz, u, () => {
          let px = 0,
            py = 0
          for (let k = 0; k < 4; k++) {
            const nx = px + (r() - 0.5) * 0.9,
              ny = py + 0.9
            f.limb(0x6e1f20, [px, py, -0.05], [nx, ny, -0.05], 0.11 - k * 0.02, 0.09 - k * 0.02, {
              rough: 0.25,
              sides: 6,
              plain: true,
            })
            px = nx
            py = ny
          }
          if (r() < 0.45)
            f.ball(0xd8b49a, 0.3, 1.5, -0.07, 0.26, 0.26, 0.16, { rough: 0.1 }).ball(
              0x160505,
              0.3,
              1.5,
              -0.15,
              0.11,
              0.13,
              0.05,
              { rough: 0.05 },
            )
        })
      }
      for (let i = 0; i < 5; i++) {
        const x = a.x + (r() - 0.5) * 9,
          z = a.z + (r() - 0.5) * 9
        f.limb(0x7a2a28, [x, a.tall, z], [x + 0.1, a.tall - 0.5 - r() * 0.9, z], 0.05, 0.015, {
          rough: 0.2,
          sides: 6,
        })
      }
    }
    if (a.type === 'hooks' || (deep > 0.55 && a.type === 'pillars')) {
      // Chains from the ceiling. Some carry a wrapped body at head height.
      for (let i = 0; i < 9; i++) {
        const x = a.x + ((i % 3) - 1) * 2.9 + (r() - 0.5),
          z = a.z + (Math.floor(i / 3) - 1) * 2.9 + (r() - 0.5),
          low = a.tall - 0.9 - r() * 0.7
        if (!clear(x, z, 0.3)) continue
        for (let y = a.tall - 0.05, k = 0; y > low; y -= 0.11, k++)
          f.box(0x4b4038, x, y, z, k % 2 ? 0.02 : 0.055, 0.1, k % 2 ? 0.055 : 0.02, { ...steel, bevel: 0 })
        if (a.type === 'hooks' && r() < 0.5) {
          const cloth: Finish = { rough: 0.95 },
            t = low - 0.1
          f.ball(0x7d786a, x, t - 0.15, z, 0.34, 0.42, 0.34, cloth)
          f.ball(0x757062, x, t - 0.78, z, 0.56, 1.1, 0.48, cloth)
          f.ball(0x6a6558, x, t - 1.45, z, 0.4, 0.8, 0.36, cloth)
          f.ball(blood, x + 0.05, t - 1.7, z, 0.33, 0.36, 0.33, { rough: 0.5 })
          for (const k of [-0.45, -0.95, -1.4])
            f.ring(0x3b2f22, x, t + k, z, 0.24, 0.018, { rough: 1, rot: [1.57, 0.1, 0] })
          f.ball(blood, x, 0.012, z, 0.9 + r() * 0.6, 0.02, 0.8, { rough: 0.25 })
        } else f.ring(0x6a5f55, x, low - 0.1, z, 0.09, 0.017, steel)
      }
    }
    // Traces.
    if (r() < deep * 0.75) {
      const t = r() * 6.28,
        len = 1.5 + r() * 2.5,
        x0 = a.x + (r() - 0.5) * 4,
        z0 = a.z + (r() - 0.5) * 4
      for (let i = 0; i < 9; i++) {
        const x = x0 + Math.cos(t) * len * (i / 8),
          z = z0 + Math.sin(t) * len * (i / 8)
        if (clear(x, z, 0.35))
          f.ball(blood, x, 0.008, z, 0.62 - i * 0.03, 0.014, 0.34, {
            rough: 0.35,
            rot: [0, -t + (r() - 0.5) * 0.3, 0],
          })
      }
    }
    if (a.type !== 'hall' && r() < deep * 0.8) {
      const [dx, dz] = walls4[Math.floor(r() * 4)],
        u = (r() - 0.5) * 7
      if (bare(dx, dz, u))
        face(dx, dz, u, () => {
          if (r() < 0.5)
            for (let i = 0; i < 5; i++)
              f.box(
                0x0c0b0b,
                -0.26 + i * 0.13,
                1.5 - Math.abs(i - 2) * 0.07,
                0,
                0.022,
                0.9 + r() * 0.3,
                0.014,
                {
                  rough: 1,
                  bevel: 0,
                  rot: [0, 0, 0.28],
                },
              )
          else
            for (let i = 0; i < 23; i++)
              f.box(
                0xb9b09a,
                -0.8 + (i % 12) * 0.13,
                1.72 - Math.floor(i / 12) * 0.34,
                0,
                0.018,
                0.24,
                0.012,
                {
                  rough: 1,
                  bevel: 0,
                  rot: [0, 0, i % 6 === 5 ? 1.1 : (r() - 0.5) * 0.15],
                },
              )
        })
    }
  }
  const joins = new Set<string>()
  // Emergency tape and depth lights stay visible with the breaker off. They
  // share the room mesh, so even a long shaft costs no extra lights or draws.
  function chasm(n: number) {
    const a = lv.rooms[n],
      c = walls[n],
      f = decor[n],
      width = cell / 2 - chasmHalf,
      amber = { glow: 0.65 },
      red = { glow: 1.5 }
    c.box(0x010203, a.x, -24, a.z, 2 * chasmHalf, 0.2, cell, { bevel: 0 })
    for (const side of [-1, 1]) {
      const x = a.x + side * chasmHalf
      c.box(mood.floor, x + (side * width) / 2, -0.12, a.z, width, 0.24, cell, { ...s, bevel: 0 })
      c.box(0x101821, x + side * 0.15, -12, a.z, 0.3, 24, cell, { bevel: 0 })
      c.box(0x101821, a.x, -12, a.z + side * (cell / 2 - 0.12), 2 * chasmHalf, 24, 0.25)
      f.box(0x191f24, x + side * 0.24, 0.01, a.z, 0.48, 0.02, cell)
      for (let j = 0; j < 20; j++)
        f.box(0xffb332, x + side * 0.24, 0.024, a.z - 5.7 + j * 0.6, 0.42, 0.012, 0.21, {
          ...amber,
          rot: [0, side * 0.55, 0],
        })
      // Paired runway chevrons, pointed across the gap from each platform.
      for (const dz of [-1, 1]) {
        for (const k of [1, 1.55])
          f.box(0xffd364, x + side * k, 0.014, a.z + dz * 0.32, 0.13, 0.02, 0.8, {
            ...amber,
            rot: [0, side * dz * 0.62, 0],
          })
        const z = a.z + dz * 1.6
        f.tube(0x545e68, x - side * 0.1, -11, z, 0.14, 21.6, 0.14, { ...steel, sides: 6 })
        f.box(0xff4c21, x - side * 0.04, -0.11, z, 0.09, 0.09, 1.1, red)
        for (let j = 0; j < 6; j++) {
          const y = -1.6 - j * 3.1
          f.box(0x303842, x - side * 0.09, y, z, 0.2, 0.27, 0.56, steel)
          f.box(0xff361d, x - side * 0.2, y, z, 0.06, 0.11, 0.33, { glow: 1.4 * 0.62 ** j })
        }
      }
    }
  }
  lv.rooms.forEach((a, n) => {
    const c = walls[n],
      f = decor[n],
      h = cell / 2
    if (a.type === 'stairs') return stairs(n)
    if (lv.ground.chasms.includes(a)) chasm(n)
    else c.box(mood.floor, a.x, -0.1, a.z, cell, 0.2, cell, { ...s, rough: 0.85, bevel: 0 })
    // Ceiling beams, pipes, cables and rubble.
    if (organic) {
      for (let k = -2; k <= 2; k++)
        for (const sx of [-1, 1])
          f.limb(
            0xd8c9a4,
            [a.x + sx * (h - 0.3), 0, a.z + k * 2.6],
            [a.x + sx * (h - 1.6), a.tall - 0.2, a.z + k * 2.6],
            0.2,
            0.14,
            { rough: 0.6 },
          )
      f.limb(0xc7b58c, [a.x, a.tall - 0.1, a.z - h + 0.4], [a.x, a.tall - 0.1, a.z + h - 0.4], 0.26, 0.26, {
        rough: 0.6,
      })
    } else {
      for (const k of [-1, 1]) f.box(mood.trim, a.x + k * 3, a.tall - 0.13, a.z, 0.3, 0.26, cell - 0.6, s)
      const p = r() < 0.5 ? 1 : -1
      f.tube(b === 'cinder' ? 0x9a5a34 : 0x7d8490, a.x + p * 5.2, a.tall - 0.45, a.z, 0.3, cell, 0.3, {
        ...steel,
        rot: [Math.PI / 2, 0, 0],
        sides: 10,
      })
      f.tube(0x5a6270, a.x + p * 4.8, a.tall - 0.32, a.z, 0.16, cell, 0.16, {
        ...steel,
        rot: [Math.PI / 2, 0, 0],
        sides: 8,
      })
    }
    if (b === 'jungle')
      for (let i = 0; i < 9; i++) {
        const x = a.x + (r() - 0.5) * 10,
          z = a.z + (r() < 0.5 ? -1 : 1) * (4.2 + r() * 1.2)
        f.limb(0x4f7a2c, [x, a.tall, z], [x + (r() - 0.5) * 0.5, a.tall - 0.8 - r() * 1.4, z], 0.035, 0.012, {
          sides: 5,
        })
      }
    if (b === 'violet' || b === 'frost')
      for (let i = 0; i < 6; i++) {
        const k = Math.floor(r() * 4),
          u = (r() - 0.5) * 9.6,
          x = a.x + (k < 2 ? (k ? 5.5 : -5.5) : u),
          z = a.z + (k < 2 ? u : k === 2 ? 5.5 : -5.5)
        if (!lv.ground.chasmAt(x, z, 0.25) && !lv.ground.hit(x, a.y, z, 0.25, 1, 0.1))
          f.gem(b === 'violet' ? 0x719889 : 0xd8f2fb, x, 0.3, z, 0.34, 1 + r(), 0.34, {
            glow: b === 'violet' ? 0.9 : 0.05,
            rough: 0.12,
            rot: [(r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7],
          })
      }
    for (let i = 0; i < 8; i++) {
      const x = a.x + (r() - 0.5) * 10.4,
        z = a.z + (r() - 0.5) * 10.4,
        k = 0.08 + r() * 0.2
      if (!lv.ground.chasmAt(x, z, 0.5) && !lv.ground.hit(x, a.y, z, 0.2, 1, 0.1))
        f.gem([mood.wall, mood.trim, 0x4b5160][i % 3], x, k * 0.25, z, k, k * 0.7, k, {
          rough: 0.95,
          rot: [i, i * 2, 0],
        })
    }
    fixture(n)
    dress(n)
    // Green signs mark the doors that lead back to the main entrance.
    for (const k of lv.links.get(n) ?? []) {
      const t = lv.rooms[k],
        key = Math.min(n, k) + '-' + Math.max(n, k)
      if (joins.has(key) || a.chamber === t.chamber) continue
      joins.add(key)
      const [deep, out] = a.depth > t.depth ? [a, t] : [t, a]
      if (deep.depth === out.depth || deep.type === 'stairs') continue
      const dx = Math.sign(out.x - deep.x),
        dz = Math.sign(out.z - deep.z),
        i = lv.rooms.indexOf(deep),
        x = deep.x + dx * (h - 0.3),
        z = deep.z + dz * (h - 0.3)
      decor[i].box(0x1c3a2a, x, 3.0, z, dx ? 0.08 : 0.8, 0.3, dx ? 0.8 : 0.08, { rough: 0.6 })
      decor[i].box(0x3dff8a, x - dx * 0.05, 3.0, z - dz * 0.05, dx ? 0.03 : 0.62, 0.12, dx ? 0.62 : 0.03, {
        glow: 1.5,
      })
      decor[i].at(x - dx * 0.05, 3.0, z - dz * 0.05, 0, dx ? Math.PI / 2 : 0, 0, () =>
        decor[i]
          .box(0x3dff8a, 0.24, 0.05, 0, 0.2, 0.05, 0.03, { glow: 1.5, rot: [0, 0, -0.7] })
          .box(0x3dff8a, 0.24, -0.05, 0, 0.2, 0.05, 0.03, { glow: 1.5, rot: [0, 0, 0.7] }),
      )
    }
  })
  for (const p of lv.props) {
    if (p.kind !== 'frame' && p.kind !== 'vent') continue
    const n = room(p.x + 0.1, p.z + 0.1),
      c = decor[n]
    c.at(p.x, p.y - lv.rooms[n].y, p.z, 0, p.yaw, 0, () => {
      if (p.kind === 'frame') {
        for (const k of [-1, 1]) c.box(mood.trim, k * 1.27, 1.35, 0, 0.18, 2.7, 0.72, { ...s, bevel: 0.04 })
        c.box(mood.trim, 0, 2.74, 0, 2.7, 0.18, 0.72, { ...s, bevel: 0.04 })
        c.box(0x22252a, 0, 0.012, 0, 2.36, 0.02, 0.66, { rough: 0.8 })
        for (let i = 0; i < 7; i++)
          c.box(0xd69b23, -0.99 + i * 0.33, 0.022, 0, 0.15, 0.012, 0.62, {
            rough: 0.9,
            bevel: 0,
            rot: [0, 0.5, 0],
          })
        for (const z of [-1, 1])
          c.at(0, 0, z * 0.365, 0, z > 0 ? Math.PI : 0, 0, () => {
            for (const k of [-1, 1]) hazard(c, k * 1.27, 0.72, 0, 1.3, 0.16, true)
            if (organic) return
            // Sector plate, with the floor number first.
            c.box(0x23272c, 0, 3.02, 0, 0.96, 0.4, 0.05, { ...steel, bevel: 0.02 })
            stencil(c, 'F' + lv.rooms[n].level + (n % 10), 0, 3.02, -0.035, 0.24, 0xe8a13a, 0.35)
          })
      } else {
        for (const k of [-1, 1]) {
          c.box(0x6d7480, k * 0.66, 0.6, 0, 0.14, 1.24, 0.66, steel)
          c.box(0x67d8ff, k * 0.66, 1.06, -0.34, 0.06, 0.12, 0.02, { glow: 2 }).box(
            0x67d8ff,
            k * 0.66,
            1.06,
            0.34,
            0.06,
            0.12,
            0.02,
            { glow: 2 },
          )
        }
        c.box(0x6d7480, 0, 1.2, 0, 1.46, 0.14, 0.66, steel)
        for (const z of [-1, 1])
          c.box(0x4b5160, 0.95, 0.35, z * 0.42, 0.7, 0.05, 0.9, { ...steel, rot: [0, 0, 1.2] })
      }
    })
  }
  // Exit doors.
  lv.gates.forEach((g, i) => {
    const n = room(g.in.x, g.in.z),
      c = decor[n],
      dx = Math.round(Math.sin(i ? g.in.yaw : Math.PI)),
      dz = Math.round(Math.cos(i ? g.in.yaw : Math.PI))
    c.at(g.in.x + dx * 0.68, 0, g.in.z + dz * 0.68, 0, dx ? Math.PI / 2 : 0, 0, () => {
      c.box(0x3a3f4a, 0, 1.4, 0, 2.5, 2.8, 0.14, steel)
      c.box(0x15171c, 0, 1.4, 0, 0.05, 2.7, 0.18)
      for (const z of [-1, 1])
        c.at(0, 0, z * 0.08, 0, z > 0 ? Math.PI : 0, 0, () => hazard(c, 0, 0.5, 0, 2.4, 0.24))
      for (const k of [-1, 1])
        c.box(0xe9b949, k * 1.3, 1.4, 0, 0.16, 2.9, 0.24, { rough: 0.7 }).box(
          0x3dff8a,
          k * 0.6,
          2.3,
          0,
          0.7,
          0.12,
          0.19,
          { glow: 2 },
        )
      c.box(0x1c3a2a, 0, 3.05, 0, 1.4, 0.4, 0.2, { rough: 0.6 }).box(0x3dff8a, 0, 3.05, 0, 1.2, 0.2, 0.24, {
        glow: 1.8,
      })
    })
    o.glows.push({ x: g.in.x, y: 2.8, z: g.in.z, color: 0x5dffa0, power: 3.5, range: 6.5, room: n })
  })
  for (const g of o.glows) if (g.room !== undefined) g.y += lv.rooms[g.room].y
  walls.forEach((c, i) => {
    const y = lv.rooms[i].y
    if (!c.empty) solid(o.clusters[i], c, wallMat, true).position.y = y
    if (!decor[i].empty) solid(o.clusters[i], decor[i], propMat, true).position.y = y
    if (neon[i].empty) return
    const mat = new T.MeshBasicMaterial({ vertexColors: true })
    solid(o.clusters[i], neon[i], mat, false).position.y = y
    o.lamps.push({ mat, hue: new T.Color(hues[i]), room: i })
  })
  // Locked doors slide up.
  const doorMat = clayMaterial({ detail: 0.95, wear: 1 })
  for (const d of lv.doors) {
    const g = new T.Group(),
      c = new Clay()
    g.position.set(d.x, d.y, d.z)
    g.rotation.y = d.along === 'z' ? Math.PI / 2 : 0
    c.box(0x5a6270, 0, 1.36, 0, 2.44, 2.72, 0.3, { ...steel, bevel: 0.05 })
    c.box(0x3a3f4a, 0, 1.36, 0, 0.08, 2.7, 0.34, steel)
    const deepRoom = lv.rooms[d.room]
    for (const z of [-1, 1])
      c.at(0, 0, z * 0.165, 0, z > 0 ? Math.PI : 0, 0, () => {
        hazard(c, 0, 0.34, 0, 2.36, 0.26)
        hazard(c, 0, 2.5, 0, 2.36, 0.16)
        for (const y of [0.9, 1.9]) c.box(0x3f464f, 0, y, 0, 2.3, 0.07, 0.05, steel)
        stencil(c, 'F' + deepRoom.level, -0.62, 1.42, -0.012, 0.58, 0xd9d2c0)
      })
    for (const z of [-1, 1]) c.box(0xff4a3a, 0.5, 1.5, z * 0.17, 0.26, 0.36, 0.03, { glow: 2.4 })
    solid(g, c, doorMat)
    o.root.add(g)
    o.doors.push(g)
  }
  return o
}
