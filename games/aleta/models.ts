import * as T from 'three'
import type { Root, World } from '../common/stage'
import { inks } from '../common/net'
import { cast, fin, Forge, loft, seaMaterial, skin } from './forge'

const dark = 0x1c2a3a
export type Diver = {
  root: Root
  body: Root
  head: Root
  eyes: Root
  arms: [Root, Root][]
  legs: [Root, Root][]
  box: Root
  raft: Root
}
export function diver(w: World, root: Root, paint: number): Diver {
  const ink = inks[paint % inks.length],
    body = w.group(root)
  const f = () => new Forge()
  cast(
    w,
    body,
    f()
      .add('pill', dark, [0, 0, 0.05], [0.86, 1.36, 0.68], [Math.PI / 2, 0, 0])
      .add('pill', ink, [0, 0.03, 0.24], [0.92, 0.95, 0.72], [Math.PI / 2, 0, 0])
      .add('box', 0xf4f7f2, [0, 0.1, -0.28], [0.84, 0.5, 0.1])
      .add('pill', 0xffc93c, [0, 0.46, 0.08], [0.42, 1.05, 0.42], [Math.PI / 2, 0, 0])
      .add('pole', 0x45505c, [0, 0.46, 0.66], [0.18, 0.2, 0.18], [Math.PI / 2, 0, 0])
      .add('box', dark, [0, 0.44, 0.22], [0.5, 0.46, 0.09])
      .add('box', dark, [0, 0.44, -0.14], [0.5, 0.46, 0.09]),
  )
  const head = w.group(body, 0, 0.12, 0.82)
  // The face looks along +z when upright, and forward and up while swimming.
  cast(
    w,
    head,
    f()
      .add('ball', 0xf0b98d, [0, 0.16, 0.12], [0.8, 0.82, 0.78])
      .add('ball', dark, [0, 0.21, 0.01], [0.92, 0.94, 0.84])
      .add('box', ink, [0, 0.5, -0.02], [0.13, 0.22, 0.6], [-0.2, 0, 0])
      .add('pill', ink, [0, 0.21, 0.42], [0.45, 0.8, 0.26], [0, 0, Math.PI / 2])
      .add('pill', 0x8fe6f5, [0, 0.21, 0.485], [0.34, 0.66, 0.16], [0, 0, Math.PI / 2])
      .add('pole', 0xff7a3d, [0.5, 0.42, 0.12], [0.11, 0.95, 0.11], [-0.25, 0, -0.08])
      .add('pole', 0xffe9d2, [0.54, 0.88, 0], [0.13, 0.16, 0.13], [-0.25, 0, -0.08])
      .add('ball', 0x9c5a42, [0, -0.08, 0.46], [0.18, 0.13, 0.1]),
  )
  const eyes = w.group(head, 0, 0.21, 0.565)
  cast(
    w,
    eyes,
    f()
      .add('ball', 0xffffff, [-0.16, 0, 0], [0.24, 0.28, 0.07])
      .add('ball', 0xffffff, [0.16, 0, 0], [0.24, 0.28, 0.07])
      .add('ball', 0x101820, [-0.13, 0, 0.03], [0.11, 0.14, 0.05])
      .add('ball', 0x101820, [0.13, 0, 0.03], [0.11, 0.14, 0.05]),
  )
  const arms = [-1, 1].map((s) => {
    const up = w.group(body, 0.42 * s, 0.05, 0.5)
    cast(w, up, f().add('pill', ink, [0, 0, 0.26], [0.27, 0.62, 0.27], [Math.PI / 2, 0, 0]))
    const low = w.group(up, 0, 0, 0.5)
    cast(
      w,
      low,
      f()
        .add('pill', dark, [0, 0, 0.22], [0.23, 0.54, 0.23], [Math.PI / 2, 0, 0])
        .add('ball', 0xffd15c, [0, 0, 0.52], [0.31, 0.22, 0.36]),
    )
    return [up, low] as [Root, Root]
  })
  const legs = [-1, 1].map((s) => {
    const up = w.group(body, 0.23 * s, -0.04, -0.55)
    cast(w, up, f().add('pill', dark, [0, 0, -0.3], [0.33, 0.76, 0.33], [Math.PI / 2, 0, 0]))
    const low = w.group(up, 0, 0, -0.6)
    cast(
      w,
      low,
      f()
        .add('pill', dark, [0, 0, -0.24], [0.27, 0.6, 0.27], [Math.PI / 2, 0, 0])
        .add('ball', ink, [0, 0, -0.56], [0.3, 0.24, 0.3])
        .add('box', ink, [0, 0, -0.92], [0.5, 0.06, 0.72])
        .add('box', 0xffffff, [0, 0.03, -1.12], [0.4, 0.05, 0.1])
        .add('ball', ink, [0, 0, -1.28], [0.56, 0.07, 0.3]),
    )
    return [up, low] as [Root, Root]
  })
  const box = w.group(root)
  battery(w, box)
  const raft = w.group(root)
  cast(
    w,
    raft,
    f()
      .add('hoop', 0xff7a3d, [0, 0.02, 0], [3, 3, 3.6], [Math.PI / 2, 0, 0])
      .add('hoop', 0xfff3dc, [0, 0.22, 0], [2.86, 2.86, 1.4], [Math.PI / 2, 0, 0])
      .add('pole', 0x2c4a63, [0, -0.02, 0], [2.3, 0.08, 2.3])
      .add('ball', 0xffc93c, [0, 0.3, 1.45], [0.74, 0.7, 0.72])
      .add('ball', 0xffc93c, [0, 0.72, 1.52], [0.6, 0.56, 0.58])
      .add('cone', 0xff6f3c, [0, 0.68, 1.95], [0.32, 0.36, 0.16], [Math.PI / 2, 0, 0])
      .add('ball', 0x141c26, [-0.2, 0.84, 1.74], [0.11, 0.13, 0.1])
      .add('ball', 0x141c26, [0.2, 0.84, 1.74], [0.11, 0.13, 0.1]),
  )
  return { root, body, head, eyes, arms, legs, box, raft }
}
function battery(w: World, g: Root) {
  cast(
    w,
    g,
    new Forge()
      .add('box', 0x2b6f8f, [0, 0.1, 0], [0.96, 0.62, 0.7])
      .add('box', 0xffc93c, [-0.28, 0.1, 0], [0.12, 0.66, 0.74])
      .add('box', 0xffc93c, [0.28, 0.1, 0], [0.12, 0.66, 0.74])
      .add('hoop', 0xff7a3d, [0, -0.1, 0], [1.7, 1.45, 1.9], [Math.PI / 2, 0, 0]),
  )
  w.part(g, 0x7dffb0, 0, 0.46, 0, 0.2, 0.12, 0.42, 'box', { glow: 1.8 })
}

export type Shark = { root: Root; tilt: Root; jaw: Root; fins: Root[]; bend: T.Vector4 }
export function shark(w: World, root: Root): Shark {
  const bend = new T.Vector4()
  const hide = seaMaterial({ bend: { value: bend }, tune: [1.2, 0.235], rough: 0.42 })
  const tilt = w.group(root)
  const tone = (s: number, z: number) => {
    if (s < -0.12 + Math.sin(z * 3) * 0.04) return 0xe9eef0
    if (z < 2.1 && z > 1.2 && s < 0.5 && s > 0 && Math.sin(z * 21) > 0.55) return 0x25323d
    return s > 0.55 ? 0x3d5466 : 0x557186
  }
  const f = new Forge()
  const rings = [
    [3.75, 0.02, 0.02, 0.02, 0.12],
    [3.62, 0.24, 0.16, 0.12, 0.12],
    [3.3, 0.5, 0.34, 0.14, 0.12],
    [2.85, 0.72, 0.52, 0.14, 0.1],
    [2.3, 0.88, 0.7, 0.3, 0.06],
    [1.9, 0.95, 0.8, 0.62, 0.02],
    [1.5, 0.99, 0.87, 0.78, 0],
    [0.9, 1.01, 0.92, 0.84, 0],
    [0.2, 0.96, 0.9, 0.82, 0],
    [-0.6, 0.82, 0.78, 0.7, 0.02],
    [-1.4, 0.6, 0.6, 0.52, 0.06],
    [-2.1, 0.4, 0.42, 0.34, 0.1],
    [-2.7, 0.23, 0.26, 0.2, 0.14],
    [-3.1, 0.14, 0.2, 0.16, 0.16],
  ]
  // Extra sections around the gills keep the slits crisp.
  const dense = rings.flatMap((q, i) => {
    const n = rings[i + 1]
    return n ? [0, 0.2, 0.4, 0.6, 0.8].map((k) => q.map((v, j) => v + (n[j] - v) * k)) : [q]
  })
  f.shape(loft(dense, tone, 26), 0)
  f.shape(
    fin(
      [
        [0.75, 0],
        [0.1, 1.05],
        [-0.62, 1.5],
        [-0.5, 0.75],
        [-0.62, 0],
      ],
      0.2,
    ),
    0x4a6376,
    [0, 0.72, 0.1],
  )
  f.shape(
    fin(
      [
        [0.2, 0],
        [-0.16, 0.34],
        [-0.36, 0.3],
        [-0.26, 0],
      ],
      0.09,
    ),
    0x4a6376,
    [0, 0.42, -1.95],
  )
  f.shape(
    fin(
      [
        [0.35, 0],
        [-0.35, 1],
        [-1.02, 1.85],
        [-0.74, 0.8],
        [-0.52, 0.1],
        [-0.72, -0.5],
        [-0.86, -1.05],
        [-0.3, -0.62],
        [0.35, -0.1],
      ],
      0.16,
    ),
    0x4a6376,
    [0, 0.16, -3.1],
  )
  f.shape(
    fin(
      [
        [0.24, 0],
        [-0.1, 0.5],
        [-0.32, 0],
      ],
      0.09,
    ),
    0x557186,
    [0.3, -0.24, -1.2],
    [1, 1, 1],
    [0, 0, -2.2],
  )
  f.shape(
    fin(
      [
        [0.24, 0],
        [-0.1, 0.5],
        [-0.32, 0],
      ],
      0.09,
    ),
    0x557186,
    [-0.3, -0.24, -1.2],
    [1, 1, 1],
    [0, 0, 2.2],
  )
  for (const s of [-1, 1]) {
    f.add('ball', 0x0a0f14, [0.7 * s, 0.28, 2.72], [0.12, 0.25, 0.28])
    f.add('ball', 0xffffff, [0.755 * s, 0.35, 2.78], [0.05, 0.08, 0.08])
    f.add('box', 0x34495a, [0.67 * s, 0.45, 2.72], [0.2, 0.09, 0.42], [0.22, 0, -0.5 * s])
    f.add('ball', 0x1d2933, [0.2 * s, 0.2, 3.5], [0.09, 0.08, 0.1])
  }
  // Scars and upper teeth.
  f.add('box', 0xb9c8d1, [0.42, 0.8, 1.2], [0.07, 0.04, 0.8], [0, 0.5, -0.4]).add(
    'box',
    0xb9c8d1,
    [0.56, 0.74, 0.95],
    [0.06, 0.04, 0.6],
    [0, 0.5, -0.5],
  )
  f.add('ball', 0x8e2f3c, [0, 0, 2.6], [1.15, 0.22, 1.7])
  for (let i = 0; i < 15; i++) {
    const a = (i / 14 - 0.5) * 2.5
    f.add(
      'cone',
      0xffffff,
      [Math.sin(a) * 0.62, -0.09, 2.25 + Math.cos(a) * 1.05],
      [0.13, 0.25, 0.1],
      [Math.PI, -a, 0],
    )
  }
  const main = cast(w, tilt, f, hide)
  main.frustumCulled = false
  const jaw = w.group(tilt, 0, -0.14, 1.75)
  const j = new Forge()
  j.shape(
    loft(
      [
        [1.5, 0.02, 0.02, 0.02, 0.02],
        [1.38, 0.28, 0.05, 0.1, 0.02],
        [1.05, 0.5, 0.06, 0.2, 0],
        [0.6, 0.66, 0.08, 0.32, -0.02],
        [0, 0.8, 0.1, 0.45, -0.04],
        [-0.4, 0.7, 0.1, 0.4, -0.04],
      ],
      (s) => (s > 0.4 ? 0xb23b49 : 0xe9eef0),
      18,
    ),
    0,
  )
  j.add('ball', 0xe0606c, [0, 0.08, 0.6], [0.66, 0.16, 1.1])
  for (let i = 0; i < 13; i++) {
    const a = (i / 12 - 0.5) * 2.5
    j.add(
      'cone',
      0xffffff,
      [Math.sin(a) * 0.55, 0.15, 0.45 + Math.cos(a) * 0.9],
      [0.12, 0.23, 0.1],
      [0, a, 0],
    )
  }
  cast(w, jaw, j)
  const fins = [-1, 1].map((s) => {
    const g = w.group(tilt, 0.85 * s, -0.3, 1.05)
    cast(
      w,
      g,
      new Forge().shape(
        fin(
          [
            [0.5, 0],
            [0.05, 0.95],
            [-0.72, 1.75],
            [-0.5, 0.7],
            [-0.38, 0],
          ],
          0.15,
        ),
        0x4a6376,
        [0, 0, 0],
        [1, 1, 1],
        [0, 0, (-Math.PI / 2) * s],
      ),
    )
    return g
  })
  return { root, tilt, jaw, fins, bend }
}

export type Gull = { root: Root; body: Root; wings: [Root, Root][]; head: Root }
export function gull(w: World, root: Root, paint: number): Gull {
  const ink = inks[paint % inks.length],
    body = w.group(root)
  cast(
    w,
    body,
    new Forge()
      .add('pill', 0xffffff, [0, 0, 0], [0.72, 1.5, 0.66], [Math.PI / 2, 0, 0])
      .add('box', 0xdfe6ea, [0, 0.05, -0.95], [0.52, 0.08, 0.62])
      .add('pill', 0xff9a3c, [0.16, -0.3, -0.5], [0.09, 0.5, 0.09], [1.3, 0, 0])
      .add('pill', 0xff9a3c, [-0.16, -0.3, -0.5], [0.09, 0.5, 0.09], [1.3, 0, 0]),
  )
  const head = w.group(body, 0, 0.2, 0.72)
  // It still wears the diving mask.
  cast(
    w,
    head,
    new Forge()
      .add('ball', 0xffffff, [0, 0.1, 0.08], [0.66, 0.64, 0.66])
      .add('pill', ink, [0, 0.17, 0.32], [0.32, 0.66, 0.24], [0, 0, Math.PI / 2])
      .add('ball', 0xffffff, [-0.15, 0.18, 0.42], [0.22, 0.24, 0.08])
      .add('ball', 0xffffff, [0.15, 0.18, 0.42], [0.22, 0.24, 0.08])
      .add('ball', 0x10161d, [-0.1, 0.17, 0.46], [0.09, 0.11, 0.06])
      .add('ball', 0x10161d, [0.2, 0.19, 0.46], [0.09, 0.11, 0.06])
      .add('cone', 0xffa838, [0, -0.02, 0.6], [0.24, 0.55, 0.2], [Math.PI / 2, 0, 0])
      .add('pole', 0xff7a3d, [0.36, 0.42, 0], [0.09, 0.7, 0.09], [-0.2, 0, -0.1]),
  )
  const wings = [-1, 1].map((s) => {
    const a = w.group(body, 0.28 * s, 0.12, 0.1)
    cast(
      w,
      a,
      new Forge()
        .add('box', 0xf7fafb, [0.5 * s, 0, 0], [1, 0.08, 0.62])
        .add('box', 0xaebcc6, [0.5 * s, 0.03, -0.2], [1, 0.06, 0.3]),
    )
    const b = w.group(a, 1 * s, 0, 0)
    cast(
      w,
      b,
      new Forge()
        .add('box', 0xd5dfe5, [0.45 * s, 0, -0.06], [0.95, 0.06, 0.5], [0, 0.2 * s, 0])
        .add('box', 0x2a3440, [0.95 * s, 0, -0.17], [0.4, 0.05, 0.3], [0, 0.4 * s, 0]),
    )
    return [a, b] as [Root, Root]
  })
  return { root, body, wings, head }
}

export function whaleModel(w: World, root: Root) {
  const bend = new T.Vector4(),
    hide = seaMaterial({ bend: { value: bend }, tune: [0, 0.12], rough: 0.5 })
  const f = new Forge()
  const rings = [
    [8.6, 0.05, 0.05, 0.05, -0.2],
    [8.2, 0.9, 0.5, 0.5, -0.2],
    [7, 1.5, 0.9, 1.1, -0.1],
    [5, 2, 1.3, 1.8, 0],
    [2.5, 2.25, 1.6, 2.1, 0],
    [0, 2.1, 1.6, 1.9, 0],
    [-3, 1.5, 1.2, 1.3, 0.05],
    [-6, 0.75, 0.75, 0.7, 0.15],
    [-8.4, 0.3, 0.35, 0.3, 0.25],
  ]
  f.shape(
    loft(
      rings,
      (s, z) =>
        s < -0.35 && z > -1 ? (Math.sin(s * 40) > 0.4 ? 0xa9bfca : 0xdfe9ec) : s > 0.6 ? 0x2d4a63 : 0x365a76,
      30,
    ),
    0,
  )
  f.shape(
    fin(
      [
        [0.6, 0],
        [-0.3, 0.7],
        [-1, 0.1],
      ],
      0.3,
    ),
    0x2d4a63,
    [0, 1.35, -2.6],
  )
  for (const s of [-1, 1]) {
    f.shape(
      fin(
        [
          [0.6, 0],
          [0.3, 2.6],
          [-0.7, 4.8],
          [-0.8, 2.2],
          [-0.7, 0],
        ],
        0.25,
      ),
      0x365a76,
      [1.7 * s, -0.7, 3.6],
      [1, 1, 1],
      [0.1, 0, -1.9 * s],
    )
    f.shape(
      fin(
        [
          [0.8, 0],
          [0, 1.6],
          [-1.3, 2.9],
          [-0.9, 1.2],
          [-0.8, 0],
        ],
        0.22,
      ),
      0x2d4a63,
      [0, 0.25, -8.3],
      [1, 1, 1],
      [0, 0, -1.55 * s],
    )
    f.add('ball', 0x0b1218, [1.72 * s, -0.25, 6.1], [0.2, 0.26, 0.3])
  }
  for (let i = 0; i < 12; i++)
    f.add(
      'half',
      0xc9d6d2,
      [Math.sin(i * 2.4) * 0.8, 0.85 - (i % 4) * 0.02, 6.9 - i * 0.12],
      [0.2, 0.18, 0.2],
    )
  const m = cast(w, root, f, hide)
  m.frustumCulled = false
  return bend
}
export function boat(w: World, root: Root) {
  const f = new Forge()
  // Hull sections from bow to stern.
  f.shape(
    loft(
      [
        [4.6, 0.05, 0.2, 0.1, 1.35],
        [4, 0.62, 0.3, 0.8, 1.2],
        [2.6, 1.35, 0.2, 1.3, 1.05],
        [0, 1.65, 0.1, 1.4, 0.95],
        [-3.2, 1.6, 0.1, 1.35, 0.95],
        [-3.7, 1.5, 0.1, 1.2, 0.95],
      ],
      (s) => (s < -0.75 ? 0x1f3b57 : s < -0.1 ? 0xff6a3c : 0xfff6e6),
      24,
    ),
    0,
  )
  f.add('box', 0xfff6e6, [0, 1.75, 0.5], [2.1, 1.35, 2.3])
    .add('box', 0x7fd4ee, [0, 1.95, 0.5], [2.2, 0.62, 2.0])
    .add('box', 0x7fd4ee, [0, 1.95, 0.55], [1.8, 0.62, 2.36])
  f.add('box', 0xff6a3c, [0, 2.5, 0.45], [2.5, 0.18, 2.8]).add(
    'pole',
    0x1f3b57,
    [0, 3.2, 0.2],
    [0.12, 1.4, 0.12],
  )
  f.add('box', 0x9c6d45, [0, 1.06, -2], [2.7, 0.08, 2.6])
  for (const s of [-1, 1]) {
    f.add('hoop', 0xff6a3c, [1.08 * s, 1.55, 0.4], [0.8, 0.8, 1.1], [0, Math.PI / 2, 0])
    f.add('pole', 0xe8eef0, [1.5 * s, 1.75, -2], [0.06, 0.06, 0.06])
    for (let i = 0; i < 4; i++) f.add('pole', 0xe8eef0, [1.5 * s, 1.4, -0.9 - i * 0.8], [0.07, 0.8, 0.07])
    f.add('pole', 0xe8eef0, [1.5 * s, 1.8, -2.1], [0.07, 2.5, 0.07], [Math.PI / 2, 0, 0])
    f.add('box', 0x25313c, [0.5 * s, 1, -3.95], [0.56, 0.95, 0.56])
  }
  cast(w, root, f)
  const lamp = w.part(root, 0xff5a3c, 0, 4, 0.2, 0.34, 0.34, 0.34, 'orb', { glow: 4 })
  return lamp
}
export function beacon(w: World, root: Root, done: boolean) {
  const c = done ? 0x5ee08a : 0xffb52e
  cast(
    w,
    root,
    new Forge()
      .add('pole', 0x1f3b57, [0, -0.1, 0], [2.6, 0.5, 2.6])
      .add('hoop', c, [0, 0.12, 0], [3.1, 3.1, 2.6], [Math.PI / 2, 0, 0])
      .add('taper', 0xfff6e6, [0, 1.1, 0], [1.9, 2, 1.9])
      .add('taper', c, [0, 1.05, 0], [1.74, 0.6, 1.74])
      .add('box', 0x24425c, [0, 1, 0.82], [0.8, 0.72, 0.3], [-0.16, 0, 0])
      .add('box', done ? 0x7dffb0 : 0xff6a3c, [0, 1.02, 0.99], [0.52, 0.4, 0.06], [-0.16, 0, 0])
      .add('box', 0x2f5f9a, [0, 1.9, -0.72], [1.4, 0.07, 0.86], [0.6, 0, 0])
      .add('pole', 0x3a4658, [0, 2.5, 0], [0.14, 1, 0.14])
      .add('pole', 0x3a4658, [0, 2.94, 0], [0.76, 0.12, 0.76]),
  )
  return w.part(root, c, 0, 3.26, 0, 0.56, 0.56, 0.56, 'orb', { glow: done ? 3.4 : 1.6 })
}
export function supply(w: World, root: Root, med: boolean) {
  const f = new Forge().add('hoop', 0xfff6e6, [0, 0, 0], [1.5, 1.5, 1.6], [Math.PI / 2, 0, 0])
  if (med)
    f.add('box', 0xffffff, [0, 0.34, 0], [0.92, 0.6, 0.72])
      .add('box', 0xf0445a, [0, 0.66, 0], [0.5, 0.05, 0.16])
      .add('box', 0xf0445a, [0, 0.66, 0], [0.16, 0.05, 0.5])
      .add('hoop', 0xf0445a, [0, 0.62, -0.36], [0.4, 0.4, 0.5])
  else
    f.add('pill', 0x36b8ea, [-0.2, 0.4, 0], [0.38, 1.05, 0.38], [0, 0, 0.25])
      .add('pill', 0xffc93c, [0.24, 0.4, 0], [0.38, 1.05, 0.38], [0, 0, -0.25])
      .add('box', 0x25313c, [0, 0.36, 0], [0.9, 0.12, 0.46])
  cast(w, root, f)
}
export function crate(w: World, root: Root) {
  battery(w, root)
}
export function duck(w: World, root: Root) {
  cast(
    w,
    root,
    new Forge()
      .add('ball', 0xffd23c, [0, 0.2, 0], [1, 0.8, 1.35])
      .add('cone', 0xffd23c, [0, 0.42, -0.62], [0.4, 0.5, 0.3], [-1, 0, 0])
      .add('ball', 0xffd23c, [0, 0.82, 0.38], [0.74, 0.7, 0.72])
      .add('cone', 0xff7a2e, [0, 0.76, 0.84], [0.36, 0.4, 0.18], [Math.PI / 2, 0, 0])
      .add('ball', 0x141c26, [-0.24, 0.94, 0.66], [0.12, 0.15, 0.1])
      .add('ball', 0x141c26, [0.24, 0.94, 0.66], [0.12, 0.15, 0.1]),
  )
}
export function jellyMesh(w: World, n: number) {
  const f = new Forge()
    .add('half', 0xff86d0, [0, 0, 0], [1.5, 1.5, 1.5])
    .add('half', 0xffd1f0, [0, 0.12, 0], [0.8, 0.9, 0.8])
  for (let i = 0; i < 8; i++) {
    const a = i * 0.785
    f.add(
      'taper',
      i % 2 ? 0xd57bff : 0xff9fdc,
      [Math.cos(a) * 0.5, -0.8, Math.sin(a) * 0.5],
      [0.11, 1.8, 0.11],
      [Math.PI, 0, 0],
    )
  }
  const m = new T.InstancedMesh(
    f.build(),
    new T.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      roughness: 0.25,
      emissive: 0xff5fc0,
      emissiveIntensity: 0.5,
    }),
    n,
  )
  m.frustumCulled = false
  m.renderOrder = 4
  w.scene.add(m)
  return m
}
export function fishMesh(w: World, n: number) {
  const f = new Forge()
    .add('pebble', 0xffffff, [0, 0, 0], [0.2, 0.36, 0.86])
    .add('cone', 0xffffff, [0, 0, -0.5], [0.06, 0.4, 0.42], [Math.PI / 2, 0, 0])
    .add('cone', 0xe8e8e8, [0, 0.18, 0], [0.05, 0.24, 0.3])
    .add('pebble', 0x10161d, [0, 0.04, 0.28], [0.2, 0.07, 0.07])
  const m = new T.InstancedMesh(f.build(), skin(w).solid, n)
  m.frustumCulled = false
  m.castShadow = true
  w.scene.add(m)
  return m
}
export function ray(w: World, root: Root, turtle: boolean) {
  const flap = [-1, 1].map((s) => {
    const g = w.group(root, 0.4 * s, 0, 0)
    const f = new Forge()
    if (turtle)
      f.add('ball', 0x7fa65a, [0.75 * s, 0, 0.45], [1.4, 0.12, 0.5], [0, 0.5 * s, 0]).add(
        'ball',
        0x7fa65a,
        [0.45 * s, 0, -0.95],
        [0.8, 0.1, 0.36],
        [0, -0.6 * s, 0],
      )
    else
      f.shape(
        fin(
          [
            [0.9, 0],
            [0.1, 1.7],
            [-0.35, 1.9],
            [-0.7, 0.7],
            [-0.9, 0],
          ],
          0.16,
        ),
        0x35506b,
        [0, 0, 0],
        [1, 1, 1],
        [0, 0, (-Math.PI / 2) * s],
      )
    cast(w, g, f)
    return g
  })
  const f = new Forge()
  if (turtle)
    f.add('ball', 0x5c7d3c, [0, 0.12, 0], [1.6, 0.86, 1.9])
      .add('ball', 0x8d9f52, [0, 0.24, 0], [1.2, 0.74, 1.4])
      .add('ball', 0x8db565, [0, 0.05, 1.2], [0.5, 0.44, 0.62])
  else {
    f.add('ball', 0x35506b, [0, 0, 0], [1.1, 0.42, 2]).add(
      'taper',
      0x1f3346,
      [0, 0, -2.3],
      [0.09, 3, 0.09],
      [-Math.PI / 2, 0, 0],
    )
    for (let i = 0; i < 9; i++)
      f.add('ball', 0xd9ecf2, [Math.sin(i * 2.4) * 0.4, 0.17, Math.cos(i * 2.4) * 0.6], [0.13, 0.06, 0.13])
  }
  cast(w, root, f)
  return flap
}
