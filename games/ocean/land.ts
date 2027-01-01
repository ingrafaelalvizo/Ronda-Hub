// Everything that stands above the water: jungle plants, villages, the harbour, the polar base
// and the floating research station.
import * as T from 'three'
import { rng } from '../common/net'
import type { World } from '../common/stage'
import type { Zone } from './data'
import { blend, fin, Forge, loft, skin, tube, type Vec } from './forge'
import { floor, isles, jungle, lake, snowLine, station, type Block, type Isle } from './world'

// ---- Plants ----
// A leaf blade that arches over, folded along its middle.
const frond = (
  f: Forge,
  at: Vec,
  turn: number,
  long: number,
  wide: number,
  drop: number,
  color: number,
  sway: number,
) => {
  for (const s of [1, -1]) {
    const g = new T.PlaneGeometry(1, 1, 1, 6),
      p = g.getAttribute('position')
    for (let k = 0; k < p.count; k++) {
      const v = p.getY(k) + 0.5,
        w = p.getX(k) > 0 ? Math.sin(Math.PI * (0.06 + v * 0.92)) * wide * 0.5 : 0
      p.setXYZ(k, w * s, (0.55 * v - drop * v * v) * long - w * 0.35, v * long * 0.94)
    }
    g.computeVertexNormals()
    f.shape(g, at, [1, 1, 1], [0, turn, 0], color, (_, y) => Math.abs(y - at[1]) * 0.1 + sway)
  }
}
const crown = (f: Forge, at: Vec, size: number, colors: [number, number], seed: number) => {
  const g = new T.IcosahedronGeometry(0.5, 2),
    p = g.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const a = Math.sin(p.getX(i) * 9 + seed) * Math.cos(p.getZ(i) * 11 + seed * 2) * 0.16 + 1
    p.setXYZ(i, p.getX(i) * a, p.getY(i) * a * 0.62, p.getZ(i) * a)
  }
  g.computeVertexNormals()
  f.shape(
    g,
    at,
    [size, size, size],
    [0, seed, 0],
    (s) => blend(colors[0], colors[1], s * 0.5 + 0.5),
    () => 0.12,
  )
}
export const plants: Record<string, () => T.BufferGeometry> = {
  // Tall jungle tree with buttress roots and hanging vines.
  kapok: () => {
    const f = new Forge(),
      bark = 0x8a7a62
    f.shape(
      tube(
        [
          [0, -0.6, 0],
          [0.1, 4, 0.1],
          [-0.1, 9, 0],
        ],
        0.55,
        0.28,
        (_, u) => blend(0x6b5c48, bark, u),
        9,
        8,
      ),
    )
    for (let i = 0; i < 5; i++) {
      const a = i * 1.257
      f.shape(
        tube(
          [
            [Math.cos(a) * 1.5, -0.5, Math.sin(a) * 1.5],
            [Math.cos(a) * 0.6, 0.5, Math.sin(a) * 0.6],
            [0, 2.1, 0],
          ],
          0.16,
          0.2,
          0x75664f,
          5,
          4,
        ),
      )
      const d = 1.7 + (i % 2) * 0.5,
        y = 9.2 + (i % 3) * 0.7
      f.shape(
        tube(
          [
            [0, 6.6 + i * 0.3, 0],
            [Math.cos(a) * d * 0.6, y - 0.9, Math.sin(a) * d * 0.6],
            [Math.cos(a) * d, y, Math.sin(a) * d],
          ],
          0.16,
          0.07,
          bark,
          5,
          4,
        ),
      )
      crown(f, [Math.cos(a) * d, y + 0.3, Math.sin(a) * d], 3.5, [0x1f5a2b, 0x5fa83f], i)
      f.shape(
        tube(
          [
            [Math.cos(a) * d, y, Math.sin(a) * d],
            [Math.cos(a) * d * 1.05, y - 2.5, Math.sin(a) * d * 1.05],
            [Math.cos(a) * d, y - 4.6, Math.sin(a) * d],
          ],
          0.035,
          0.02,
          0x4f7a35,
          4,
          5,
        ),
        [0, 0, 0],
        [1, 1, 1],
        [0, 0, 0],
        undefined,
        (_, q) => Math.max(0, 9 - q) * 0.12,
      )
    }
    crown(f, [0, 10.9, 0], 4, [0x24632d, 0x74ba48], 9)
    return f.build()
  },
  banana: () => {
    const f = new Forge()
    f.shape(
      tube(
        [
          [0, -0.2, 0],
          [0.05, 1.2, 0],
          [0, 2.3, 0],
        ],
        0.17,
        0.1,
        0x8fa257,
        8,
        5,
      ),
    )
    for (let i = 0; i < 8; i++)
      frond(
        f,
        [0, 2.2, 0],
        i * 0.79,
        2.1 + (i % 3) * 0.3,
        0.62,
        0.85,
        blend(0x4f9a35, 0xa6d152, (i % 4) / 3),
        0.05,
      )
    for (let i = 0; i < 9; i++)
      f.add(
        'bead',
        0xf3d23c,
        [0.3 + Math.cos(i) * 0.09, 1.75 - (i % 3) * 0.13, Math.sin(i * 2.1) * 0.1],
        [0.07, 0.24, 0.07],
        [0, 0, 0.5],
      )
    return f.build()
  },
  fern: () => {
    const f = new Forge()
    for (let i = 0; i < 9; i++)
      frond(
        f,
        [0, 0, 0],
        i * 0.698,
        1.05 + (i % 3) * 0.16,
        0.3,
        0.52,
        blend(0x2f7a34, 0x86c552, (i % 4) / 3),
        0.02,
      )
    return f.build()
  },
  // Stilt roots stand in the water and hide small fish.
  mangrove: () => {
    const f = new Forge(),
      wood = 0x6f5b46
    f.shape(
      tube(
        [
          [0, 1.3, 0],
          [0.15, 2.6, 0],
          [0, 3.9, 0.1],
        ],
        0.2,
        0.11,
        0x857059,
        7,
        5,
      ),
    )
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698,
        d = 1 + (i % 3) * 0.34
      f.shape(
        tube(
          [
            [0, 1.5 + (i % 3) * 0.2, 0],
            [Math.cos(a) * d * 0.66, 0.95, Math.sin(a) * d * 0.66],
            [Math.cos(a) * d, -1.9, Math.sin(a) * d],
          ],
          0.085,
          0.05,
          wood,
          5,
          6,
        ),
      )
    }
    for (let i = 0; i < 4; i++)
      crown(
        f,
        [Math.cos(i * 1.57) * 0.95, 3.9 + (i % 2) * 0.5, Math.sin(i * 1.57) * 0.95],
        2.3,
        [0x35662f, 0x86b04b],
        i + 3,
      )
    return f.build()
  },
  reed: () => {
    const f = new Forge()
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4,
        d = Math.sqrt(i / 12) * 0.5,
        h = 1.3 + (i % 4) * 0.25,
        x = Math.cos(a) * d,
        z = Math.sin(a) * d
      f.shape(
        tube(
          [
            [x, -0.6, z],
            [x * 1.1, h * 0.5, z * 1.1],
            [x * 1.4, h, z * 1.4],
          ],
          0.022,
          0.012,
          blend(0x6f8f3c, 0xbcc868, (i % 3) / 2),
          4,
          3,
        ),
        [0, 0, 0],
        [1, 1, 1],
        [0, 0, 0],
        undefined,
        (_, y) => Math.max(0, y) * 0.15,
      )
      if (i % 3 === 0)
        f.add('bead', 0x7a4d2a, [x * 1.4, h + 0.1, z * 1.4], [0.07, 0.3, 0.07], [0, 0, 0], 0.18)
    }
    return f.build()
  },
  blossom: () => {
    const f = new Forge()
    for (let i = 0; i < 6; i++) frond(f, [0, 0, 0], i * 1.05, 0.5, 0.17, 0.5, 0x3f8a3c, 0.02)
    for (let i = 0; i < 5; i++) {
      const a = i * 1.3,
        c = [0xff5f7e, 0xffb03c, 0xf06bd0][i % 3]
      f.shape(
        tube(
          [
            [0, 0, 0],
            [Math.cos(a) * 0.16, 0.32 + i * 0.04, Math.sin(a) * 0.16],
          ],
          0.014,
          0.01,
          0x4f8f3f,
          4,
          2,
        ),
      )
      for (let k = 0; k < 5; k++)
        f.add(
          'bead',
          c,
          [
            Math.cos(a) * 0.16 + Math.cos(k * 1.26) * 0.06,
            0.34 + i * 0.04,
            Math.sin(a) * 0.16 + Math.sin(k * 1.26) * 0.06,
          ],
          [0.09, 0.03, 0.09],
          [0, 0, 0],
          0.05,
        )
      f.add(
        'bead',
        0xfff0a0,
        [Math.cos(a) * 0.16, 0.36 + i * 0.04, Math.sin(a) * 0.16],
        [0.05, 0.05, 0.05],
        [0, 0, 0],
        0.05,
      )
    }
    return f.build()
  },
  log: () =>
    new Forge()
      .shape(
        tube(
          [
            [-1.6, 0.22, 0],
            [0, 0.26, 0.1],
            [1.7, 0.2, -0.05],
          ],
          0.27,
          0.2,
          0x6d573f,
          9,
          8,
        ),
      )
      .add('disc', 0xb08f62, [-1.6, 0.22, 0], [0.5, 0.06, 0.5], [0, 0, Math.PI / 2])
      .add('stone', 0x5c8a3b, [-0.4, 0.45, 0.05], [0.9, 0.16, 0.4])
      .add('pole', 0x6d573f, [0.7, 0.5, 0], [0.12, 0.6, 0.12], [0.3, 0, -0.5])
      .build(),
}
export const leafy = ['kapok', 'banana', 'fern', 'mangrove', 'reed', 'blossom']

// ---- Station decks ----
const rail = (f: Forge, r: number, gaps: number[], y: number, color = 0xf4f7f8) => {
  const n = Math.max(12, Math.round(r * 2.2))
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2,
      open = gaps.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < 2.7 / r)
    if (open) continue
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r,
      wide = (Math.PI * 2 * r) / n
    f.add('pole', color, [x, y + 0.5, z], [0.06, 1, 0.06])
    for (const h of [0.55, 1]) f.add('box', color, [x, y + h, z], [0.05, 0.05, wide * 1.03], [0, -a, 0])
  }
}
export function deck(b: Block) {
  const f = new Forge(),
    r = b.r,
    t = b.top,
    white = 0xf3f6f7,
    teal = 0x1f9c96,
    amber = 0xffb23e,
    steel = 0x8b98a1,
    glass = 0x2b4b63,
    dx = b.x - station.x,
    dz = b.z - station.z,
    inward = Math.atan2(-dz, -dx)
  if (b.use === 'walk') {
    const a = Math.atan2(dz, dx)
    f.add('box', 0xc9b48c, [0, t - 0.1, 0], [5, 0.2, 3], [0, -a, 0])
    for (const s of [-1, 1]) {
      const x = -Math.sin(a) * 1.45 * s,
        z = Math.cos(a) * 1.45 * s
      f.add('box', white, [x, t + 0.95, z], [5, 0.06, 0.06], [0, -a, 0])
      f.add('box', white, [x, t + 0.5, z], [5, 0.04, 0.04], [0, -a, 0])
      for (const q of [-2, 0, 2])
        f.add('pole', white, [x + Math.cos(a) * q, t + 0.45, z + Math.sin(a) * q], [0.06, 1, 0.06])
      f.add('pole', amber, [x * 0.9, -0.3, z * 0.9], [1.1, 4.6, 1.1], [0, -a, Math.PI / 2])
    }
    return f.build()
  }
  const top = new T.CylinderGeometry(r, r * 0.97, 0.5, 8).rotateY(Math.PI / 8)
  f.shape(top, [0, t - 0.25, 0], [1, 1, 1], [0, 0, 0], (s) => (s > 0.5 ? 0xd9dfe0 : teal))
  f.shape(
    new T.CylinderGeometry(r * 0.985, r * 0.94, 0.34, 8).rotateY(Math.PI / 8),
    [0, t - 0.62, 0],
    [1, 1, 1],
    [0, 0, 0],
    amber,
  )
  // Pontoons carry the deck, braced to a ballast ring below.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8,
      x = Math.cos(a) * r * 0.8,
      z = Math.sin(a) * r * 0.8
    f.add('pole', i % 2 ? 0xe9eef0 : amber, [x, b.low + 1, z], [r * 0.26, 2.9, r * 0.26]).add(
      'ball',
      0x3b4a55,
      [x, b.low - 0.4, z],
      [r * 0.26, 0.9, r * 0.26],
    )
  }
  if (b.use !== 'dock') {
    for (let i = 0; i < 4; i++) {
      // Mooring chains run to the sea floor.
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4,
        x = Math.cos(a) * r * 0.75,
        z = Math.sin(a) * r * 0.75,
        out = 1.5,
        bed = floor(b.x + x * out, b.z + z * out)
      f.shape(
        tube(
          [
            [x, b.low, z],
            [x * 1.1, (b.low + bed) * 0.55, z * 1.1],
            [x * out, bed, z * out],
          ],
          0.09,
          0.09,
          0x57646c,
          5,
          8,
        ),
      )
      f.add('box', 0x4b565d, [x * out, bed + 0.3, z * out], [1.4, 0.8, 1.4])
    }
    rail(f, r * 0.95, b.use === 'hub' ? [0, Math.PI / 2, Math.PI, -Math.PI / 2] : [inward], t)
  }
  const windows = (x: number, y: number, z: number, d: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      f.add(
        'box',
        glass,
        [x + Math.cos(a) * d, y, z + Math.sin(a) * d],
        [0.1, 0.9, (d * 4.2) / n],
        [0, -a, 0],
      )
    }
  }
  if (b.use === 'hub') {
    f.shape(new T.CylinderGeometry(6.3, 6.6, 3, 24), [0, t + 1.5, 0], [1, 1, 1], [0, 0, 0], white)
    windows(0, t + 1.8, 0, 6.42, 14)
    f.add('disc', teal, [0, t + 3.1, 0], [13.6, 0.35, 13.6])
    f.shape(
      new T.SphereGeometry(5.4, 22, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      [0, t + 3.2, 0],
      [1, 0.78, 1],
      [0, 0, 0],
      (_, v) => blend(0xbfe6ee, 0x5aa9bd, v),
    )
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI
      f.shape(
        new T.TorusGeometry(5.44, 0.07, 5, 24, Math.PI),
        [0, t + 3.2, 0],
        [1, 0.78, 1],
        [0, a, 0],
        white,
      )
    }
    f.add('pole', white, [3.2, t + 8, 3.2], [0.34, 9.6, 0.34])
      .add('dome', 0xe7edef, [3.2, t + 11.4, 2.2], [2.4, 1.6, 2.4], [-1, 0, 0])
      .add('ball', 0xff4a3d, [3.2, t + 13, 3.2], [0.42, 0.42, 0.42])
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
      f.add('box', amber, [Math.cos(a) * 6.5, t + 1.15, Math.sin(a) * 6.5], [0.3, 2.3, 1.7], [0, -a, 0]).add(
        'box',
        glass,
        [Math.cos(a) * 6.62, t + 1.3, Math.sin(a) * 6.62],
        [0.2, 1.5, 1.1],
        [0, -a, 0],
      )
    // Glass observation room under the water, with a lift shaft.
    f.add('pole', steel, [0, -3.2, 0], [2.6, 5.4, 2.6]).shape(
      new T.SphereGeometry(4, 24, 14),
      [0, -7.4, 0],
      [1, 0.78, 1],
      [0, 0, 0],
      (s) => (Math.abs(s) < 0.45 ? 0x7cd3e6 : white),
    )
    for (let i = 0; i < 12; i++)
      f.add(
        'box',
        white,
        [Math.cos(i * 0.5236) * 3.95, -7.4, Math.sin(i * 0.5236) * 3.95],
        [0.22, 3, 0.22],
        [0, -i * 0.5236, 0],
      )
  } else if (b.use === 'lab') {
    const a = inward + Math.PI / 2,
      c = Math.cos(a),
      s = Math.sin(a)
    for (const k of [-1, 1]) {
      const x = c * 3 * k,
        z = s * 3 * k
      f.add(
        'pole',
        k > 0 ? white : 0xdfeceb,
        [x, t + 1.9, z],
        [3.6, r * 0.95, 3.6],
        [0, -inward, Math.PI / 2],
      )
      f.add('pole', teal, [x, t + 1.9, z], [3.72, 0.7, 3.72], [0, -inward, Math.PI / 2])
      for (let q = -2; q <= 2; q++)
        f.add(
          'ball',
          glass,
          [
            x + c * 1.66 * k + Math.cos(inward) * q * 1.6,
            t + 2.3,
            z + s * 1.66 * k + Math.sin(inward) * q * 1.6,
          ],
          [0.9, 0.9, 0.9],
        )
    }
    f.add('box', steel, [0, t + 1.3, 0], [2.4, 2.6, 2.4], [0, -inward, 0])
      .add('pole', white, [c * 3, t + 5.4, s * 3], [0.12, 4, 0.12])
      .add('disc', amber, [c * 3, t + 7.4, s * 3], [1.3, 0.08, 1.3])
    for (let i = 0; i < 4; i++)
      f.add(
        'pole',
        [0x66d9c5, 0xffc65c][i % 2],
        [
          -Math.cos(inward) * (r * 0.66) + c * (i - 1.5) * 1.5,
          t + 0.9,
          -Math.sin(inward) * (r * 0.66) + s * (i - 1.5) * 1.5,
        ],
        [1.1, 1.8, 1.1],
      )
  } else if (b.use === 'pad') {
    f.add('disc', 0x36444e, [0, t + 0.03, 0], [r * 1.65, 0.08, r * 1.65]).add(
      'ring',
      0xffffff,
      [0, t + 0.1, 0],
      [r * 1.55, r * 1.55, 0.6],
      [Math.PI / 2, 0, 0],
    )
    for (const q of [-1.7, 1.7]) f.add('box', 0xffffff, [q, t + 0.1, 0], [0.7, 0.06, 5])
    f.add('box', 0xffffff, [0, t + 0.1, 0], [3, 0.06, 0.7])
    // A small helicopter.
    f.add('ball', amber, [0, t + 1.7, -0.6], [2.2, 2.1, 3.6])
      .add('ball', 0x2b4b63, [0, t + 1.85, -1.5], [1.8, 1.5, 2])
      .shape(
        tube(
          [
            [0, t + 1.9, 0.9],
            [0, t + 2.2, 3],
            [0, t + 2.5, 5],
          ],
          0.42,
          0.14,
          amber,
          8,
          5,
        ),
      )
      .shape(
        fin(
          [
            [0, -0.4, 0.4, 0.1],
            [1.3, 0.1, 0.5, 0.05],
          ],
          white,
        ),
        [0, t + 2.4, 4.9],
      )
      .add('pole', steel, [0, t + 3, -0.5], [0.16, 0.8, 0.16])
      .add('box', 0x39454d, [0, t + 3.4, -0.5], [0.24, 0.05, 8.6], [0, 0.6, 0])
      .add('box', 0x39454d, [0, t + 3.42, -0.5], [0.24, 0.05, 8.6], [0, 0.6 + Math.PI / 2, 0])
    for (const q of [-0.95, 0.95])
      f.add('pole', steel, [q, t + 0.32, -0.5], [0.12, 3.4, 0.12], [Math.PI / 2, 0, 0]).add(
        'pole',
        steel,
        [q * 0.8, t + 0.75, -0.5],
        [0.1, 0.9, 0.1],
        [0, 0, q * 0.4],
      )
  } else if (b.use === 'farm') {
    for (let i = 0; i < 3; i++)
      for (let k = 0; k < 3; k++) {
        const x = (i - 1) * 4.2,
          z = (k - 1) * 3.6
        f.add('box', 0x1d3a66, [x, t + 1.25, z], [3.7, 0.1, 2.3], [0.42, 0, 0]).add(
          'box',
          0xaab6bd,
          [x, t + 1.19, z],
          [3.9, 0.08, 2.5],
          [0.42, 0, 0],
        )
        for (const q of [-1, 0, 1])
          f.add('box', 0x7fa4d8, [x + q * 1.1, t + 1.32, z], [0.05, 0.03, 2.3], [0.42, 0, 0])
        f.add('pole', steel, [x, t + 0.6, z], [0.16, 1.2, 0.16])
      }
    // Kelp lines hang below this deck.
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4,
        d = Math.sqrt(i / 10) * r * 0.75,
        x = Math.cos(a) * d,
        z = Math.sin(a) * d
      f.shape(
        tube(
          [
            [x, -1.4, z],
            [x + 0.4, -4, z],
            [x, -7.5, z + 0.4],
          ],
          0.05,
          0.03,
          0x6a7f2a,
          4,
          6,
        ),
      )
      for (let k = 0; k < 7; k++)
        f.shape(
          fin(
            [
              [0, -0.08, 0.08, 0.01],
              [0.9, -0.03, 0.05, 0.004],
            ],
            blend(0x6f8a2b, 0xbdb046, k / 7),
            4,
            4,
          ),
          [x + 0.2, -2 - k * 0.8, z],
          [1, 1, 1],
          [0, k * 2, 1.9],
        )
    }
  } else {
    f.add('box', 0xc9b48c, [0, t, 0], [r * 1.5, 0.12, r * 1.1])
      .add('ring', 0xff5b3a, [r * 0.6, t + 0.5, 0], [1, 1, 1.5])
      .add('box', amber, [-r * 0.5, t + 0.4, 1], [1.2, 0.8, 0.9])
    for (const q of [-0.4, 0.4]) f.add('pole', steel, [r * 0.95, t - 0.5, q], [0.08, 3.2, 0.08])
    for (let i = 0; i < 4; i++) f.add('box', steel, [r * 0.95, t - 1.6 + i * 0.6, 0], [0.08, 0.06, 0.8])
  }
  return f.build()
}

// ---- Settlements ----
type Site = { x: number; z: number; r: number; build: (f: Forge, y: number) => void }
const near = (i: Isle, a: number, d: number) => ({
  x: i.x + Math.cos(a) * i.r * d,
  z: i.z + Math.sin(a) * i.r * d,
})
// A hut on stilts under a palm roof.
const hut = (f: Forge, x: number, y: number, z: number, turn: number, roof = 0xb98d4f, wall = 0xd9bd8a) => {
  const c = Math.cos(turn),
    s = Math.sin(turn),
    at = (px: number, py: number, pz: number): Vec => [x + px * c + pz * s, y + py, z - px * s + pz * c]
  for (const px of [-1.7, 1.7])
    for (const pz of [-1.5, 1.5]) f.add('pole', 0x6b5238, at(px, 0, pz), [0.2, 3.2, 0.2])
  f.add('box', 0x9a7a52, at(0, 1.25, 0), [4.8, 0.18, 4.4], [0, turn, 0])
    .add('box', wall, at(0, 2.3, -0.2), [3.6, 2, 3], [0, turn, 0])
    .add('box', 0x4c3a28, at(0, 2.05, 1.32), [0.9, 1.5, 0.08], [0, turn, 0])
    .add('box', 0xffd98a, at(1.15, 2.5, 1.32), [0.7, 0.6, 0.06], [0, turn, 0])
  f.shape(
    new T.ConeGeometry(3.7, 2.1, 4, 3).rotateY(Math.PI / 4),
    at(0, 4.2, 0),
    [1, 1, 0.95],
    [0, turn, 0],
    (_, v) => blend(blend(roof, 0x6d4f2a, 0.5), roof, v),
  )
  for (let i = 0; i < 4; i++)
    f.add('box', 0x8a6b45, at(0, 0.2 + i * 0.3, 2.6 - i * 0.18), [1.1, 0.07, 0.25], [0, turn, 0])
}
const house = (
  f: Forge,
  x: number,
  y: number,
  z: number,
  turn: number,
  wall: number,
  roof: number,
  w = 5,
  h = 3,
) => {
  const c = Math.cos(turn),
    s = Math.sin(turn),
    at = (px: number, py: number, pz: number): Vec => [x + px * c + pz * s, y + py, z - px * s + pz * c]
  f.add('box', wall, at(0, h / 2 - 0.5, 0), [w, h + 1, w * 0.8], [0, turn, 0])
  // Gable roof with a small overhang, ridge along the front.
  const side = new T.Shape([
      new T.Vector2(-w * 0.5, 0),
      new T.Vector2(w * 0.5, 0),
      new T.Vector2(0, w * 0.42),
    ]),
    gable = new T.ExtrudeGeometry(side, { depth: w * 1.12, bevelEnabled: false })
  gable.translate(0, 0, -w * 0.56).rotateY(Math.PI / 2)
  f.shape(gable, at(0, h, 0), [1, 1, 1], [0, turn, 0], roof)
  f.add('box', 0x5b4634, at(0, 0.95, w * 0.41), [1, 1.9, 0.1], [0, turn, 0])
  for (const q of [-1, 1])
    f.add('box', 0xffdf9a, at(q * w * 0.3, h * 0.58, w * 0.41), [0.9, 0.9, 0.08], [0, turn, 0]).add(
      'box',
      0xf7f3ea,
      at(q * w * 0.3, h * 0.58, w * 0.405),
      [1.12, 1.12, 0.06],
      [0, turn, 0],
    )
}
const crates = (f: Forge, x: number, y: number, z: number, seed: number) => {
  const r = rng(seed)
  for (let i = 0; i < 5; i++)
    f.add(
      'box',
      [0xb98a54, 0x9a7044, 0x3f7f8c][i % 3],
      [x + (r() - 0.5) * 3, y + 0.4 + (i > 3 ? 0.8 : 0), z + (r() - 0.5) * 2.4],
      [0.9, 0.9, 0.9],
      [0, r() * 2, 0],
    )
}
const sites: Site[] = []
{
  const village = isles[13],
    port = isles[6]
  // A fishing village around a beach fire.
  const centre = near(village, Math.PI, 0.5)
  sites.push({
    ...centre,
    r: 34,
    build(f, y) {
      const ground = (x: number, z: number) => floor(centre.x + x, centre.z + z) - y
      for (let i = 0; i < 9; i++) {
        const a = i * 0.698 + 0.3,
          d = 12 + (i % 3) * 6,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d
        if (ground(x, z) + y < 0.6) continue
        hut(
          f,
          x,
          ground(x, z),
          z,
          Math.atan2(-x, -z),
          [0xb98d4f, 0xc79a58, 0xa87c45][i % 3],
          [0xd9bd8a, 0xe8d3a4, 0x9fc4bb][i % 3],
        )
      }
      for (let i = 0; i < 8; i++)
        f.add(
          'stone',
          0x6d6a66,
          [Math.cos(i * 0.785) * 1.1, ground(0, 0) + 0.1, Math.sin(i * 0.785) * 1.1],
          [0.6, 0.4, 0.6],
        )
      f.add('cone', 0xff9a3c, [0, ground(0, 0) + 0.7, 0], [0.8, 1.3, 0.8]).add(
        'cone',
        0xffe07a,
        [0.1, ground(0, 0) + 0.6, 0.1],
        [0.45, 1, 0.45],
      )
      // Racks of drying fish and two canoes.
      for (const k of [-1, 1]) {
        const x = k * 6.5,
          g = ground(x, 2)
        for (const q of [-1.5, 1.5]) f.add('pole', 0x7a6044, [x + q, g + 0.9, 2], [0.1, 1.9, 0.1])
        f.add('pole', 0x7a6044, [x, g + 1.75, 2], [0.07, 3.3, 0.07], [0, 0, Math.PI / 2])
        for (let i = 0; i < 6; i++)
          f.add('bead', 0xc9d6da, [x - 1.2 + i * 0.48, g + 1.45, 2], [0.1, 0.5, 0.18])
        const bx = -14 + k * 2.5,
          bz = k * 7
        f.shape(
          loft(
            [
              [-2.6, 0.02, 0.5, 0],
              [-1.8, 0.4, 0.34, 0.25],
              [0, 0.55, 0.28, 0.32],
              [1.8, 0.4, 0.34, 0.25],
              [2.6, 0.02, 0.5, 0],
            ],
            0x8d5a34,
            14,
            12,
          ),
          [bx, ground(bx, bz) + 0.35, bz],
          [1, 1, 1],
          [0, k * 0.4, 0],
        )
      }
      crates(f, 5, ground(5, -5), -5, 4)
    },
  })
  // Harbour town with warehouses, a crane and a lighthouse.
  const quay = near(port, Math.PI, 0.62)
  sites.push({
    ...quay,
    r: 62,
    build(f, y) {
      const ground = (x: number, z: number) => floor(quay.x + x, quay.z + z) - y,
        walls = [0xe9dcc3, 0xd4856a, 0x86b3b8, 0xf0c573, 0xc9d2c0],
        roofs = [0x8f4a38, 0x49616e, 0x7a4a34]
      for (let i = 0; i < 16; i++) {
        const x = 6 + Math.floor(i / 4) * 12,
          z = (i % 4) * 12 - 19 + (Math.floor(i / 4) % 2) * 3
        if (ground(x, z) + y < 0.8) continue
        house(
          f,
          x,
          ground(x, z),
          z,
          -Math.PI / 2 + Math.sin(i * 5) * 0.12,
          walls[i % 5],
          roofs[i % 3],
          5 + (i % 3),
          3 + ((i * 7) % 4),
        )
      }
      for (const z of [-30, 29]) {
        const g = ground(-2, z)
        f.add('box', 0x7f9aa6, [-2, g + 2.4, z], [13, 5.6, 9])
        f.shape(
          new T.CylinderGeometry(4.8, 4.8, 13, 16, 1, false, 0, Math.PI),
          [-2, g + 5.1, z],
          [0.5, 1, 1],
          [0, 0, Math.PI / 2],
          0x5d747f,
        )
        f.add('box', 0xd8a13c, [-8.55, g + 1.7, z], [0.15, 3.4, 4])
      }
      // Cargo crane at the head of the pier.
      const g = ground(-14, 9)
      for (const a of [-1.6, 1.6])
        for (const q of [-1.6, 1.6]) f.add('box', 0xe07b2e, [-14 + a, g + 5, 9 + q], [0.35, 10.5, 0.35])
      f.add('box', 0xe07b2e, [-14, g + 10.4, 9], [4.2, 0.9, 4.2])
        .add('box', 0xe07b2e, [-20, g + 12.2, 9], [17, 0.55, 0.7], [0, 0, -0.16])
        .add('box', 0xf1eee6, [-13, g + 11.6, 9], [2.3, 1.8, 2.3])
        .add('pole', 0x3b4449, [-26.5, g + 9.6, 9], [0.07, 7.4, 0.07])
        .add('box', 0x3f7f8c, [-26.5, g + 5.4, 9], [3, 1.4, 1.5])
      for (let i = 0; i < 4; i++) crates(f, -9, ground(-9, -8 + i * 5), -8 + i * 5, i + 20)
      for (let i = 0; i < 6; i++)
        f.add(
          'box',
          [0xc9473a, 0x2f7fb0, 0x3f9a6b][i % 3],
          [0, ground(0, 46) + 1.2 + (i % 2) * 2.4, 42 + Math.floor(i / 2) * 3],
          [6.2, 2.3, 2.5],
        )
    },
  })
  const light = (i: Isle, a: number, d: number) => {
    const at = near(i, a, d)
    sites.push({
      ...at,
      r: 9,
      build(f) {
        f.shape(new T.CylinderGeometry(1.7, 2.9, 17, 20, 10), [0, 7.5, 0], [1, 1, 1], [0, 0, 0], (_, v) =>
          Math.floor(v * 5) % 2 ? 0xd0453a : 0xf7f3ea,
        )
        f.add('disc', 0x39454d, [0, 16.1, 0], [5, 0.3, 5])
          .add('pole', 0xffe9a0, [0, 17.3, 0], [2.3, 2.2, 2.3])
          .add('dome', 0xd0453a, [0, 18.3, 0], [3.2, 2.6, 3.2])
          .add('box', 0x5b4634, [2.6, 1, 0], [0.5, 2.2, 1.1])
        for (let k = 0; k < 10; k++)
          f.add(
            'pole',
            0xf7f3ea,
            [Math.cos(k * 0.628) * 2.35, 16.8, Math.sin(k * 0.628) * 2.35],
            [0.06, 1.1, 0.06],
          )
        house(f, 5.5, floor(at.x + 5.5, at.z + 1) - floor(at.x, at.z), 1, 0.4, 0xf1e8d8, 0x8f4a38, 4, 2.4)
      },
    })
  }
  light(port, -1.9, 0.86)
  light(isles[14], 0.6, 0.45)
  light(isles[12], 2.4, 0.82)
  // Beach huts on the seal islands.
  for (const [k, a, d] of [
    [0, 0.5, 0.72],
    [0, 2.6, 0.7],
    [1, 2.3, 0.62],
    [2, -0.6, 0.64],
    [3, 1.9, 0.6],
    [15, 1, 0.5],
    [5, 3.9, 0.5],
  ]) {
    const at = near(isles[k], a, d)
    sites.push({
      ...at,
      r: 13,
      build(f, y) {
        for (let i = 0; i < 3; i++) {
          const x = Math.cos(i * 2.1 + a) * 6.5,
            z = Math.sin(i * 2.1 + a) * 6.5
          hut(f, x, floor(at.x + x, at.z + z) - y, z, i * 2 + a, 0xc79a58, [0xf1dfb8, 0x8fc7c0, 0xf0b08a][i])
        }
        // Parasols and boards.
        for (let i = 0; i < 4; i++) {
          const x = Math.cos(a) * (9 + i) - Math.sin(a) * (i - 1.5) * 3.4,
            z = Math.sin(a) * (9 + i) + Math.cos(a) * (i - 1.5) * 3.4,
            g = floor(at.x + x, at.z + z) - y
          f.add('pole', 0xf7f3ea, [x, g + 1.1, z], [0.08, 2.4, 0.08])
          f.shape(
            new T.ConeGeometry(1.5, 0.6, 10, 1),
            [x, g + 2.3, z],
            [1, 1, 1],
            [0, 0, 0],
            (_, v) => [0xff6b5a, 0x35b6b0, 0xffc64a, 0xf7f3ea][(i + Math.floor(v * 2)) % 4],
          )
          f.add(
            'bead',
            [0xffc64a, 0xff6b5a, 0x35b6b0][i % 3],
            [x + 1.3, g + 0.08, z],
            [0.6, 0.1, 2],
            [0, i, 0],
          )
        }
      },
    })
  }
  // A temple the forest has taken back, and a ranger tower over the lake.
  const ruin = { x: jungle.x + 84, z: jungle.z - 64 }
  sites.push({
    ...ruin,
    r: 24,
    build(f) {
      const stone = 0x8c8a78,
        moss = 0x5f7f45
      for (let i = 0; i < 6; i++) {
        const w = 24 - i * 3.6
        f.add('box', i % 2 ? stone : 0x7d7b69, [0, i * 1.7 - 1.4, 0], [w, 1.8, w]).add(
          'box',
          moss,
          [w * 0.2, i * 1.7 - 0.47, w * 0.35],
          [w * 0.5, 0.1, w * 0.24],
        )
      }
      f.add('box', stone, [0, 10.3, 0], [4.6, 3.2, 4.6])
        .add('box', 0x2c2b25, [0, 9.9, 2.35], [1.6, 2.2, 0.12])
        .add('box', 0x9c9a86, [0, 12.1, 0], [5.8, 0.6, 5.8])
      for (let i = 0; i < 16; i++) f.add('box', 0xa3a08c, [0, i * 0.55 - 0.6, 12.4 - i * 0.62], [3, 0.4, 0.9])
      for (const s of [-1, 1]) {
        f.add('box', stone, [s * 7, 1.4, 14], [1.7, 4.4, 1.7]).add(
          'ball',
          0x9c9a86,
          [s * 7, 4.3, 14],
          [2.1, 2.2, 2.1],
        )
        for (const q of [-0.4, 0.4]) f.add('bead', 0x2c2b25, [s * 7 + q, 4.5, 15], [0.35, 0.3, 0.2])
      }
    },
  })
  const post = { x: lake.x - 52, z: lake.z + 30 }
  sites.push({
    ...post,
    r: 7,
    build(f) {
      for (const x of [-1.7, 1.7])
        for (const z of [-1.7, 1.7]) f.add('pole', 0x7a6044, [x, 3.5, z], [0.3, 9, 0.3])
      for (let i = 0; i < 4; i++)
        f.add(
          'box',
          0x7a6044,
          [0, 1.5 + i * 1.7, i % 2 ? 1.7 : -1.7],
          [4.6, 0.12, 0.12],
          [0, 0, i % 2 ? 0.5 : -0.5],
        )
      f.add('box', 0x9a7a52, [0, 8, 0], [4.8, 0.2, 4.8])
        .add('box', 0xc9a873, [0, 9.1, 0], [3.4, 2, 3.4])
        .add('box', 0x2b4b63, [0, 9.4, 1.72], [2.4, 0.8, 0.06])
      f.shape(
        new T.ConeGeometry(3.9, 1.7, 4).rotateY(Math.PI / 4),
        [0, 10.9, 0],
        [1, 1, 1],
        [0, 0, 0],
        0x6f8a3c,
      )
      for (let i = 0; i < 14; i++) f.add('box', 0x6b5238, [2.5, 0.4 + i * 0.55, 0], [0.08, 0.07, 0.8])
    },
  })
  // Polar base: red modules on legs, a drill tower, flags and a cache of barrels.
  for (const [x, seed] of [
    [-240, 1],
    [820, 2],
  ]) {
    const at = { x, z: snowLine(x) - 62 }
    sites.push({
      ...at,
      r: 26,
      build(f, y) {
        const ground = (px: number, pz: number) => floor(at.x + px, at.z + pz) - y
        for (let i = 0; i < 4; i++) {
          const px = (i - 1.5) * 8.2,
            pz = i % 2 ? 3.5 : 0,
            g = ground(px, pz) + 1.6
          f.add('box', [0xd5402f, 0xe5912d][(i + seed) % 2], [px, g + 1.5, pz], [7, 3, 4.6]).add(
            'box',
            0xf6f9fb,
            [px, g + 3.1, pz],
            [7.3, 0.25, 4.9],
          )
          for (const q of [-2, 0, 2]) f.add('box', 0xffe29a, [px + q, g + 1.8, pz + 2.33], [1.1, 0.9, 0.06])
          for (const a of [-3, 3])
            for (const b of [-1.8, 1.8]) f.add('pole', 0x5b6770, [px + a, g - 1.2, pz + b], [0.24, 3, 0.24])
          if (i) f.add('box', 0x8b98a1, [px - 4.1, g + 1.3, 1.8], [1.6, 2, 2])
        }
        const g = ground(6, -12)
        for (let i = 0; i < 3; i++)
          f.shape(
            tube(
              [
                [6 + Math.cos(i * 2.09) * 2.6, g - 0.5, -12 + Math.sin(i * 2.09) * 2.6],
                [6, g + 12, -12],
              ],
              0.16,
              0.1,
              0xe5912d,
              5,
              2,
            ),
          )
        f.add('ball', 0xff4a3d, [6, g + 12.2, -12], [0.5, 0.5, 0.5]).add(
          'dome',
          0xe7edef,
          [-12, ground(-12, -9), -9],
          [8, 7, 8],
        )
        for (let i = 0; i < 8; i++)
          f.add(
            'pole',
            [0xd5402f, 0x2f7fb0][i % 2],
            [14 + (i % 4) * 1.1, ground(15, 8) + 0.55, 8 + Math.floor(i / 4) * 1.1],
            [0.9, 1.2, 0.9],
          )
        for (let i = 0; i < 6; i++) {
          const px = Math.cos(i * 1.047) * 17,
            pz = Math.sin(i * 1.047) * 15,
            q = ground(px, pz)
          f.add('pole', 0x5b6770, [px, q + 1, pz], [0.07, 2.6, 0.07]).add(
            'box',
            0xff6b3a,
            [px + 0.45, q + 2, pz],
            [0.9, 0.5, 0.04],
          )
        }
      },
    })
  }
}
const shores = new Map<Zone, [number, number, number, number]>()
// A dry spot at the water's edge with a view out to sea.
export function shoreOf(zone: Zone) {
  let at = shores.get(zone)
  if (at) return at
  if (zone === 'antarctica') at = [-130, 0, snowLine(-130) - 7, Math.PI]
  else {
    const i = isles[{ tropics: 1, open: 11, fishing: 13, jungle: 7, sanctuary: 5 }[zone]],
      turn = zone === 'jungle' ? 2.6 : zone === 'sanctuary' ? 0.2 : 1.1
    let d = i.r * 1.3
    while (d > 4 && floor(i.x + Math.cos(turn) * d, i.z + Math.sin(turn) * d) < 0.75) d -= 0.5
    at = [i.x + Math.cos(turn) * d, 0, i.z + Math.sin(turn) * d, Math.atan2(-Math.cos(turn), -Math.sin(turn))]
  }
  shores.set(zone, at)
  return at
}
// Plants keep clear of buildings and of the spots where the species screen looks.
export const built = (x: number, z: number) =>
  sites.some((s) => Math.hypot(s.x - x, s.z - z) < s.r) ||
  (['jungle', 'tropics', 'open', 'fishing'] as const).some((q) => {
    const [a, , b] = shoreOf(q)
    return Math.hypot(a - x, b - z) < 9
  })
export const isleAt = (x: number, z: number) => isles.find((i) => Math.hypot(i.x - x, i.z - z) < i.r * 1.5)

export class Settlements {
  private parts: { mesh: T.Mesh; x: number; z: number; r: number }[] = []
  private puff = 0
  constructor(readonly w: World) {
    const paint = skin({ rough: 0.8, side: T.DoubleSide })
    for (const s of sites) {
      const f = new Forge(),
        y = floor(s.x, s.z)
      s.build(f, y)
      const mesh = w.mesh(w.scene, f.build(), paint)
      mesh.position.set(s.x, y, s.z)
      mesh.castShadow = mesh.receiveShadow = true
      this.parts.push({ mesh, x: s.x, z: s.z, r: s.r })
    }
  }
  update(eye: T.Vector3, below: boolean, dt: number) {
    for (const p of this.parts)
      p.mesh.visible = Math.hypot(p.x - eye.x, p.z - eye.z) - p.r < (below ? 70 : 560)
    if (below || (this.puff += dt) < 0.3) return
    this.puff = 0
    // Volcanoes smoke.
    for (const i of isles)
      if (i.look === 'volcano' && Math.hypot(i.x - eye.x, i.z - eye.z) < 480)
        this.w.fx.emit(i.x, floor(i.x, i.z) + 3, i.z, {
          sprite: 'smoke',
          n: 1,
          color: [0x6d6a68, 0x9a9693],
          size: 7,
          grow: 3.4,
          life: 7,
          speed: 3.2,
          dir: [0.35, 1, 0.1],
          spread: 0.2,
          alpha: 0.42,
          area: 3,
        })
  }
}
