// Geometry of trees, landmarks and small life around the track. Origin on the ground, front at -z.
import { Bag, ball, bar, drum, pose, ring, skin, slab, turn, type Finish } from './mesh'
import type { Theme } from './track'

const { PI, sin, cos } = Math
type Bags = Partial<Record<Finish, Bag>>
const bright = (from: number, to: number, y0: number, y1: number) => (y: number) =>
  from + (to - from) * Math.min(1, Math.max(0, (y - y0) / (y1 - y0)))
const blob = (
  b: Bag,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  shade: (y: number) => number,
) => b.put(ball(9, 6), color, pose(x, y, z, { sx: w, sy: h, sz: w * 0.94, ry: x * 3 + z }), shade)

function round(tones: number[], tall: number, trunk = 0x8a5a38) {
  const b = new Bag(),
    f = bright(0.62, 1.22, tall * 0.35, tall * 1.05)
  b.put(
    turn(
      [
        [0.26, 0],
        [0.17, tall * 0.28],
        [0.13, tall * 0.55],
      ],
      7,
    ),
    trunk,
  )
  blob(b, tones[0], 0, tall * 0.66, 0, 2.6, 2.3, f)
  blob(b, tones[1], 0.75, tall * 0.56, 0.35, 1.7, 1.5, f)
  blob(b, tones[0], -0.7, tall * 0.52, -0.3, 1.7, 1.45, f)
  blob(b, tones[1], 0.1, tall * 0.9, -0.1, 1.6, 1.35, f)
  return b
}
function poplar(tone: number) {
  const b = new Bag()
  b.put(
    turn(
      [
        [0.2, 0],
        [0.13, 1.4],
      ],
      7,
    ),
    0x8a5a38,
  )
  b.put(
    turn(
      [
        [0, 0.8],
        [0.72, 1.5],
        [0.92, 2.7],
        [0.66, 4.4],
        [0.28, 5.7],
        [0, 6.2],
      ],
      9,
    ),
    tone,
    pose(),
    bright(0.62, 1.2, 0.8, 6),
  )
  return b
}
function bush(tones: number[]) {
  const b = new Bag(),
    f = bright(0.6, 1.15, 0, 1.3)
  blob(b, tones[0], 0, 0.5, 0, 1.7, 1.25, f)
  blob(b, tones[1], 0.7, 0.4, 0.3, 1.2, 0.95, f)
  blob(b, tones[0], -0.65, 0.35, -0.2, 1.15, 0.85, f)
  return b
}
function pine(tone: number, snow: number) {
  const b = new Bag()
  b.put(
    turn(
      [
        [0.22, 0],
        [0.16, 1],
      ],
      7,
    ),
    0x7a5138,
  )
  for (let i = 0; i < 4; i++) {
    const y = 0.7 + i * 1.15,
      r = 1.55 - i * 0.33,
      h = 1.75 - i * 0.1
    b.put(
      turn(
        [
          [0, y + 0.18],
          [r, y],
          [r * 0.92, y + 0.12],
          [r * 0.45, y + h * 0.55],
        ],
        9,
      ),
      tone,
      pose(0, 0, 0, { ry: i * 0.7 }),
      bright(0.7, 1.05, 0.6, 5),
    )
    b.put(
      turn(
        [
          [r * 0.98, y + 0.06],
          [r * 0.62, y + h * 0.42],
          [0, y + h],
        ],
        9,
      ),
      snow,
      pose(0, 0, 0, { ry: i * 0.7 }),
    )
  }
  return b
}
function cactus() {
  const b = new Bag(),
    green = 0x4f9a5a,
    f = bright(0.75, 1.15, 0, 4)
  b.put(
    turn(
      [
        [0.34, 0],
        [0.4, 1.4],
        [0.38, 3],
        [0.26, 3.5],
        [0, 3.66],
      ],
      10,
    ),
    green,
    pose(),
    f,
  )
  for (const [d, y, h] of [
    [1, 1.3, 1.5],
    [-1, 1.8, 1.2],
  ]) {
    const [s, m] = bar([d * 0.3, y, 0], [d * 0.95, y + 0.16, 0], 0.22, 8)
    b.put(s, green, m, f)
    b.put(
      turn(
        [
          [0.23, 0],
          [0.24, h - 0.3],
          [0.15, h - 0.06],
          [0, h],
        ],
        9,
      ),
      green,
      pose(d * 0.95, y + 0.05, 0),
      f,
    )
  }
  b.put(ball(8, 5), 0xff6a8a, pose(0.1, 3.7, 0, { s: 0.3 }))
  return b
}
function spire(tones: number[]) {
  // Layered sandstone needle
  const b = new Bag()
  let y = -0.6
  for (let i = 0; i < 6; i++) {
    const r = 1.7 - i * 0.2 + (i % 2) * 0.16,
      h = 0.85
    b.put(
      turn(
        [
          [r * 1.04, y],
          [r * 0.95, y + h * 0.5],
          [r * 0.9, y + h],
          [r * 0.6, y + h + 0.02],
        ],
        8,
      ),
      tones[i % tones.length],
      pose(sin(i) * 0.1, 0, cos(i * 2) * 0.1, { ry: i }),
    )
    y += h
  }
  b.put(ball(8, 5), tones[0], pose(0, y + 0.05, 0, { sx: 1.4, sy: 0.5, sz: 1.3 }))
  return b
}
function palm() {
  const b = new Bag()
  let x = 0,
    y = 0
  for (let i = 0; i < 6; i++) {
    const nx = x + 0.06 + i * 0.05,
      ny = y + 0.92
    b.put(
      turn(
        [
          [0.2 - i * 0.015, 0],
          [0.15 - i * 0.012, 0.95],
        ],
        8,
      ),
      i % 2 ? 0xb98d5e : 0xa87c50,
      pose(x, y, 0, { rz: -(nx - x) }),
    )
    x = nx
    y = ny
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2,
      rows = [0, 0.7, 1.5, 2.3, 2.95].map((d, k) => {
        const w = [0.1, 0.42, 0.46, 0.3, 0.02][k],
          h = y + 0.1 + 0.5 * sin(d * 1.1) - d * d * 0.19
        const at = (s: number, e: number) => [x + cos(a) * d - sin(a) * s, h + e, sin(a) * d + cos(a) * s]
        return [at(-w, -0.12), at(0, 0.06), at(w, -0.12), at(0, 0.02)]
      })
    b.put(
      skin(rows, { caps: false }),
      i % 2 ? 0x55b04a : 0x3f9a45,
      pose(),
      bright(0.8, 1.2, y - 1.4, y + 0.5),
    )
  }
  for (const a of [0, 2, 4])
    b.put(ball(8, 6), 0x7a4a2a, pose(x + cos(a) * 0.2, y - 0.08, sin(a) * 0.2, { s: 0.32 }))
  return b
}
// A few trees that belong together, as offsets from the middle: x, z, kind, turn, size.
export const grove = [
  [0, 0, 0, 0.4, 1.25],
  [4.2, 1.6, 0, 2, 0.95],
  [-3.8, 2.6, 1, 1, 1.05],
  [1.4, -4.4, 0, 3, 1.1],
  [-3.4, -3, 2, 5, 1],
  [4.6, -3.4, 1, 4, 0.85],
  [0.8, 4.8, 2, 2.4, 0.9],
]
export function treesOf(theme: Theme): Bag[] {
  if (theme === 'alpine')
    return [pine(0x2f7d62, 0xf4fafd), pine(0x3b8f6c, 0xf4fafd), bush([0xdfeef5, 0xc7dde8])]
  if (theme === 'canyon') return [cactus(), spire([0xd57a48, 0xb85c36, 0xe79a62]), bush([0xb7b050, 0x9c9a48])]
  if (theme === 'coast') return [palm(), palm(), bush([0x5fb653, 0x7ecb5e])]
  if (theme === 'autumn')
    return [round([0xe8772c, 0xf29a35], 4.4), round([0xd2452b, 0xe0632f], 4), poplar(0xf2bd3a)]
  return [round([0x4f9f3c, 0x6cba48], 4.3), poplar(0x4a9a4b), bush([0x63b047, 0x7cc653])]
}
const kitOf = () => {
  const bags: Bags = {}
  return { bags, get: (f: Finish) => (bags[f] ??= new Bag()) }
}
export const seats: [number, number, number][] = []
for (let row = 0; row < 4; row++)
  for (let i = 0; i < 12; i++)
    if ((row * 7 + i * 5) % 9) seats.push([-6.6 + i * 1.2, 1.15 + row * 0.85, -1.9 + row * 1.35])
export function landmark(
  id: string,
  theme: Theme,
): { still: Bags; moving?: Bags; pivot?: [number, number, number] } {
  const { bags, get } = kitOf(),
    toy = get('toy')
  if (id === 'stand') {
    for (let row = 0; row < 4; row++) {
      toy.put(
        slab(15, 0.85 * (row + 1) + 0.4, 1.35, 0.05),
        row % 2 ? 0xfdf6e6 : 0xf0452c,
        pose(0, (0.85 * (row + 1) + 0.4) / 2 - 0.35, -1.95 + row * 1.35),
      )
      toy.put(slab(14.6, 0.12, 0.6, 0.04), 0x2b74e8, pose(0, 0.95 + row * 0.85, -1.8 + row * 1.35))
    }
    for (const x of [-7.3, 0, 7.3]) toy.bar(0x3b4250, [x, 0, 3], [x, 7.4, 3], 0.13)
    // Striped awning
    for (let i = 0; i < 10; i++) {
      const x = -6.75 + i * 1.5
      toy.put(slab(1.5, 0.12, 6.2, 0.04), i % 2 ? 0xfdf6e6 : 0xf0452c, pose(x, 6.75, 0.2, { rx: 0.16 }))
      toy.put(
        drum(0.75, 0.75, 0.14, 12, 0.02),
        i % 2 ? 0xfdf6e6 : 0xf0452c,
        pose(x, 6.24, -2.9, { rx: PI / 2 + 0.16 }),
      )
    }
    for (const x of [-7.5, 7.5]) toy.put(slab(0.12, 1, 5.6, 0.04), 0x3b4250, pose(x, 1.6, 0.1, { rx: -0.55 }))
    return { still: bags }
  }
  if (id === 'balloon') {
    const profile: [number, number][] = [
        [0.75, 3.4],
        [1.9, 4.9],
        [3.2, 7],
        [3.75, 9],
        [3.4, 11],
        [2.2, 12.5],
        [0, 13.2],
      ],
      tones =
        theme === 'alpine'
          ? [0xe23d3d, 0xf7f9fb]
          : theme === 'coast'
            ? [0xf25f7c, 0xfdf6e6, 0xffc52e]
            : [0xf0452c, 0xffc52e, 0xfdf6e6, 0x25a7a0],
      gore = turn(profile, 2, PI / 6)
    for (let i = 0; i < 12; i++) toy.put(gore, tones[i % tones.length], pose(0, 0, 0, { ry: (i * PI) / 6 }))
    toy.put(drum(0.62, 0.72, 1, 12, 0.08), 0xa5713f, pose(0, 1.1, 0))
    toy.put(ring(0.72, 0.09, 14, 6), 0x6b4526, pose(0, 1.62, 0))
    for (const [x, z] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ])
      toy.bar(0x6b4526, [x * 0.45, 1.6, z * 0.45], [x * 0.52, 3.6, z * 0.52], 0.03, 5)
    get('glow').put(ball(8, 6), 0xffb347, pose(0, 2.4, 0, { sx: 0.24, sy: 0.6, sz: 0.24 }))
    return { still: {}, moving: bags }
  }
  if (id === 'windmill') {
    toy.put(
      turn(
        [
          [2.7, -1.5],
          [2.5, 0.6],
          [1.75, 6.6],
          [1.85, 6.8],
          [1.85, 7],
        ],
        10,
      ),
      0xfdf6e6,
    )
    toy.put(
      turn(
        [
          [2.1, 7],
          [1.7, 8.2],
          [0, 9.2],
        ],
        12,
      ),
      0xe2582c,
    )
    toy.box(0x7a4c2d, 0, 1.2, -2.35, 1.1, 2.2, 0.3)
    for (const [y, r] of [
      [3.6, 2.05],
      [5.4, 1.85],
    ])
      toy.box(0x3f7fb5, 0, y, -r, 0.7, 0.8, 0.2)
    toy.put(ring(2.12, 0.12, 20, 6), 0xe2582c, pose(0, 2.2, 0))
    const m = kitOf(),
      t = m.get('toy')
    t.put(drum(0.35, 0.35, 0.9, 12), 0x7a4c2d, pose(0, 0, 0.2, { rx: PI / 2 }))
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2,
        c = cos(a),
        s = sin(a)
      t.bar(0x7a4c2d, [0, 0, 0], [c * 5, s * 5, 0], 0.1, 6)
      for (let k = 0; k < 5; k++)
        t.put(
          slab(0.86, 0.78, 0.05, 0.02),
          k % 2 ? 0xfdf6e6 : 0xf6d9a8,
          pose(c * (1.4 + k * 0.82) - s * 0.5, s * (1.4 + k * 0.82) + c * 0.5, 0, { rz: a }),
        )
    }
    return { still: bags, moving: m.bags, pivot: [0, 7.6, -2.4] }
  }
  if (id === 'arch') {
    const tones = [0xf0452c, 0xfdf6e6]
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * PI,
        b = ((i + 1.04) / 18) * PI
      const [s, m] = bar([cos(a) * 8.6, sin(a) * 7.4, 0], [cos(b) * 8.6, sin(b) * 7.4, 0], 0.95, 12)
      toy.put(s, tones[i % 2], m)
    }
    return { still: bags }
  }
  if (id === 'house') {
    const roof = theme === 'coast' ? 0x3f9fd0 : theme === 'alpine' ? 0xf4fafd : 0xc7502f,
      wall = theme === 'canyon' ? 0xe8b98a : theme === 'alpine' ? 0xa87448 : 0xfdf0d8
    const cottage = (x: number, z: number, s: number, ry: number) => {
      const at = (px: number, py: number, pz: number, o = {}) =>
        pose(x, 0, z, { ry, s }).multiply(pose(px, py, pz, o))
      toy.put(slab(4, 3.4, 3.4, 0.08), wall, at(0, 1.2, 0))
      const gable = [
        [-2.05, 2.85],
        [0, 4.7],
        [2.05, 2.85],
      ]
      toy.put(
        skin(
          [-1.66, 1.66].map((d) => gable.map(([a, b]) => [a, b, d])),
          {},
        ),
        wall,
        at(0, 0, 0),
      )
      for (const d of [-1, 1])
        toy.put(slab(2.95, 0.22, 4.1, 0.06), roof, at(d * 1.14, 3.86, 0, { rz: -d * 0.735 }))
      toy.put(slab(0.55, 1.5, 0.55, 0.05), 0x9a6a50, at(1.1, 4.6, 0.7))
      toy.put(slab(0.95, 1.8, 0.12, 0.04), 0x7a4c2d, at(-0.8, 0.95, -1.72))
      toy.put(slab(1.1, 0.96, 0.1, 0.03), 0xfdfaf0, at(0.9, 1.6, -1.72))
      get('glow').put(slab(0.86, 0.72, 0.08, 0.02), 0x9a7a48, at(0.9, 1.6, -1.76))
      for (const d of [-1, 1]) get('glow').put(slab(0.08, 0.7, 0.8, 0.02), 0x9a7a48, at(d * 2.03, 1.6, 0))
    }
    cottage(-2, 0.6, 1, 0.12)
    cottage(3.1, -0.8, 0.8, -0.5)
    for (let i = 0; i < 7; i++)
      toy.put(slab(0.16, 0.9, 0.1, 0.03), 0xfdfaf0, pose(-4.8 + i * 0.6, 0.35, -2.7))
    toy.put(slab(4.2, 0.1, 0.06, 0.02), 0xfdfaf0, pose(-3, 0.5, -2.7))
    return { still: bags }
  }
  if (id === 'tower') {
    for (let i = 0; i < 5; i++)
      toy.put(
        turn(
          [
            [2 - i * 0.22, i * 2.1 - 1],
            [1.8 - i * 0.22, i * 2.1 + 1.1],
          ],
          18,
        ),
        i % 2 ? 0xfdf6e6 : 0xf0452c,
      )
    toy.put(drum(1.5, 1.5, 0.3, 18, 0.06), 0x3b4250, pose(0, 9.6, 0))
    toy.put(ring(1.42, 0.05, 20, 5), 0xfdf6e6, pose(0, 10.3, 0))
    get('glow').put(drum(0.62, 0.62, 1.4, 14, 0.1), 0xffe9a0, pose(0, 10.45, 0))
    toy.put(
      turn(
        [
          [1.15, 11.1],
          [0.9, 11.6],
          [0, 12.4],
        ],
        16,
      ),
      0xf0452c,
    )
    toy.put(ball(8, 6), 0xffc52e, pose(0, 12.5, 0, { s: 0.4 }))
    toy.box(0x7a4c2d, 0, 0.9, -1.95, 0.9, 1.9, 0.3)
    return { still: bags }
  }
  if (id === 'duck') {
    const y = 0xffcf2e
    toy.put(ball(20, 14), y, pose(0, 1.6, 0.3, { sx: 6, sy: 4.4, sz: 7.4 }))
    toy.put(
      turn(
        [
          [1.5, 0],
          [0.9, 1.6],
          [0, 2.6],
        ],
        14,
      ),
      y,
      pose(0, 2.2, 3, { rx: 0.7 }),
    )
    toy.put(ball(20, 14), y, pose(0, 5, -1.7, { s: 3.9 }))
    toy.put(ball(16, 10), 0xff8420, pose(0, 4.7, -3.7, { sx: 2, sy: 0.7, sz: 2 }))
    for (const d of [-1, 1]) {
      toy.put(ball(12, 8), 0x1a1c22, pose(d * 0.95, 5.6, -3.2, { s: 0.55 }))
      toy.put(ball(8, 6), 0xffffff, pose(d * 0.9, 5.75, -3.42, { s: 0.2 }))
      toy.put(ball(14, 9), 0xf7b91c, pose(d * 2.7, 1.9, 0.6, { sx: 1.1, sy: 2.4, sz: 4.2, rz: d * 0.3 }))
    }
    return { still: {}, moving: bags }
  }
  if (id === 'rocks') {
    const m = get('matte'),
      tones =
        theme === 'canyon'
          ? [0xcd7045, 0xb55b37, 0xe0905c]
          : theme === 'alpine'
            ? [0x93a0b0, 0x7a8799, 0xf4fafd]
            : [0xb7aa94, 0x9b8f7b, 0xcabfa8]
    for (const [x, z, s, i] of [
      [0, 0, 5.4, 0],
      [2.6, 1.2, 3.4, 1],
      [-2.4, 1.4, 3.8, 2],
      [0.6, -2.4, 2.8, 1],
      [-1.9, -1.9, 2, 0],
    ])
      m.put(
        ball(7, 5),
        tones[i],
        pose(x, s * 0.22, z, { sx: s, sy: s * 0.86, sz: s * 0.9, ry: x + s, rx: z * 0.1 }),
        bright(0.75, 1.1, 0, 4),
      )
    return { still: bags }
  }
  // Row of flag poles. Their cloth is added by the landscape.
  for (let i = 0; i < 5; i++) {
    toy.bar(0xfdf6e6, [-6 + i * 3, -0.6, 0], [-6 + i * 3, 5.6, 0], 0.08, 7)
    toy.put(ball(8, 6), 0xffc52e, pose(-6 + i * 3, 5.7, 0, { s: 0.3 }))
  }
  return { still: bags }
}
// Pennant with enough segments to wave. The pole is at x = 0.
export function pennant() {
  const b = new Bag(),
    w = 9
  const row = (y: number) => Array.from({ length: w }, (_, i) => [(i / (w - 1)) * 1.9, y, 0])
  b.put(skin([row(0.62), row(-0.62)], { closed: false, caps: false }), 0xffffff)
  return b
}
export function person() {
  const body = new Bag(),
    head = new Bag()
  body.put(
    turn(
      [
        [0.3, 0],
        [0.33, 0.12],
        [0.27, 0.5],
        [0.15, 0.66],
        [0, 0.68],
      ],
      9,
    ),
    0xffffff,
  )
  for (const d of [-1, 1]) {
    const [s, m] = bar([d * 0.22, 0.52, 0], [d * 0.47, 0.8, -0.08], 0.075, 6)
    body.put(s, 0xffffff, m)
  }
  head.put(ball(12, 9), 0xffffff, pose(0, 0.88, 0, { s: 0.5 }))
  return { body, head }
}
export function boat() {
  const b = new Bag()
  b.put(
    skin(
      [
        [-3, 0.2, 0.5],
        [-1.5, 1, 0],
        [0.5, 1.15, 0],
        [2.4, 0.9, 0.05],
      ].map(([z, w, up]) => [
        [-w, 0.7 + up, z],
        [-w * 0.6, -0.3 + up, z],
        [w * 0.6, -0.3 + up, z],
        [w, 0.7 + up, z],
      ]),
      {},
    ),
    0xfdf6e6,
  )
  b.bar(0x8a5a38, [0, 0.4, -0.2], [0, 6.4, -0.2], 0.08, 6)
  b.put(
    skin(
      [
        [
          [-0.02, 0.9, 0],
          [-0.02, 6.2, -0.1],
          [-0.02, 1, 2.9],
        ],
        [
          [0.02, 0.9, 0],
          [0.02, 6.2, -0.1],
          [0.02, 1, 2.9],
        ],
      ],
      {},
    ),
    0xf0452c,
  )
  b.put(
    skin(
      [
        [
          [-0.02, 0.9, -0.4],
          [-0.02, 5.6, -0.3],
          [-0.02, 1, -2.5],
        ],
        [
          [0.02, 0.9, -0.4],
          [0.02, 5.6, -0.3],
          [0.02, 1, -2.5],
        ],
      ],
      {},
    ),
    0xfdf6e6,
  )
  return b
}
export function gull() {
  const b = new Bag()
  b.put(
    skin(
      [
        [
          [-1, 0.18, 0.1],
          [-0.45, 0.3, -0.12],
          [0, 0, -0.2],
        ],
        [
          [-1, 0.18, 0.14],
          [-0.42, 0.3, 0.22],
          [0, 0, 0.3],
        ],
      ],
      { closed: false, caps: false },
    ),
    0xffffff,
  )
  b.put(
    skin(
      [
        [
          [0, 0, -0.2],
          [0.45, 0.3, -0.12],
          [1, 0.18, 0.1],
        ],
        [
          [0, 0, 0.3],
          [0.42, 0.3, 0.22],
          [1, 0.18, 0.14],
        ],
      ],
      { closed: false, caps: false },
    ),
    0xffffff,
  )
  b.put(ball(6, 5), 0xffffff, pose(0, 0, 0.02, { sx: 0.16, sy: 0.14, sz: 0.62 }))
  return b
}
export function tuft() {
  const b = new Bag()
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + 0.4,
      c = cos(a),
      s = sin(a),
      h = 0.42 + ((i * 2) % 3) * 0.11
    b.put(
      {
        p: [
          c * 0.06 - s * 0.05,
          0,
          s * 0.06 + c * 0.05,
          c * 0.06 + s * 0.05,
          0,
          s * 0.06 - c * 0.05,
          c * 0.24,
          h,
          s * 0.24,
        ],
        n: [0, 1, 0, 0, 1, 0, 0, 1, 0],
        i: [0, 1, 2],
      },
      0xffffff,
      pose(),
      (y) => (y > 0.1 ? 1.15 : 0.62),
    )
  }
  return b
}
export function flower() {
  const b = new Bag()
  b.put({ p: [-0.02, 0, 0, 0.02, 0, 0, 0, 0.42, 0], n: [0, 1, 0, 0, 1, 0, 0, 1, 0], i: [0, 1, 2] }, 0x4f8f3a)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2,
      a2 = a + 0.9
    b.put(
      {
        p: [0, 0.42, 0, cos(a) * 0.17, 0.47, sin(a) * 0.17, cos(a2) * 0.17, 0.47, sin(a2) * 0.17],
        n: [0, 1, 0, 0, 1, 0, 0, 1, 0],
        i: [0, 2, 1],
      },
      0xffffff,
    )
  }
  return b
}
