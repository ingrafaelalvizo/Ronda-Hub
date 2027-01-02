// Eight original emblems for hulls, drawn as flat polygons in a unit square.
import * as T from 'three'
import type { Side, V3 } from './data'
import { Facets, type P2 } from './shipkit'
import { hullSlot, slot } from './matter'

type Shape = { color: number; pts: P2[]; lift?: number }
const main = slot(hullSlot.accent),
  deep = slot(hullSlot.second),
  pale = slot(hullSlot.base, 1.2)
const poly = (n: number, r: number, turn = 0, x = 0, y = 0): P2[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + turn
    return [x + Math.sin(a) * r, y + Math.cos(a) * r]
  })
const star = (n: number, r: number, k: number, turn = 0): P2[] =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = (i / (n * 2)) * Math.PI * 2 + turn,
      q = i % 2 ? r * k : r
    return [Math.sin(a) * q, Math.cos(a) * q]
  })
const flip = (p: P2[]): P2[] => p.map(([x, y]): P2 => [-x, y]).reverse()
const pair = (color: number, pts: P2[], lift = 0): Shape[] => [
  { color, pts, lift },
  { color, pts: flip(pts), lift },
]
const arc = (r0: number, r1: number, a0: number, a1: number, n = 14): P2[] => [
  ...Array.from({ length: n + 1 }, (_, i): P2 => {
    const a = a0 + ((a1 - a0) * i) / n
    return [Math.sin(a) * r1, Math.cos(a) * r1]
  }),
  ...Array.from({ length: n + 1 }, (_, i): P2 => {
    const a = a1 - ((a1 - a0) * i) / n
    return [Math.sin(a) * r0, Math.cos(a) * r0]
  }),
]
const half = [arc(0.42, 0.5, 0, Math.PI), arc(0.42, 0.5, Math.PI, Math.PI * 2)]
const emblems: Shape[][] = [
  // Rising wing
  [
    ...pair(main, [
      [0.03, -0.2],
      [0.5, 0.34],
      [0.36, 0.06],
      [0.44, 0.08],
      [0.28, -0.12],
      [0.34, -0.13],
      [0.03, -0.42],
    ]),
    { color: deep, pts: poly(18, 0.13, 0, 0, 0.2), lift: 1 },
  ],
  // Lane star
  [
    ...half.map((pts) => ({ color: main, pts })),
    { color: main, pts: star(4, 0.4, 0.3) },
    { color: deep, pts: star(4, 0.24, 0.42, Math.PI / 4), lift: 1 },
  ],
  // Jackal mask
  [
    ...pair(main, [
      [0, 0.16],
      [0.12, 0.22],
      [0.3, 0.5],
      [0.36, 0.1],
      [0.26, -0.12],
      [0.1, -0.46],
      [0, -0.5],
    ]),
    ...pair(
      pale,
      [
        [0.08, 0.02],
        [0.27, 0.13],
        [0.22, -0.02],
        [0.1, -0.06],
      ],
      1,
    ),
  ],
  // Cog eye
  [
    { color: main, pts: star(10, 0.5, 0.8) },
    { color: pale, pts: poly(24, 0.32), lift: 1 },
    {
      color: deep,
      pts: [
        [-0.27, 0],
        [0, 0.17],
        [0.27, 0],
        [0, -0.17],
      ],
      lift: 2,
    },
    { color: main, pts: poly(14, 0.09), lift: 3 },
  ],
  // Crescent and lance
  [
    {
      color: main,
      pts: [
        ...arc(0.5, 0.5, 0.7, 5.58, 22).slice(0, 23),
        ...Array.from({ length: 23 }, (_, i): P2 => {
          const a = 5.3 - (i / 22) * 4.32
          return [Math.sin(a) * 0.36, Math.cos(a) * 0.36 + 0.09]
        }),
      ],
    },
    {
      color: deep,
      pts: [
        [0, 0.52],
        [0.07, 0.3],
        [0.03, 0.26],
        [0.03, -0.3],
        [-0.03, -0.3],
        [-0.03, 0.26],
        [-0.07, 0.3],
      ],
      lift: 1,
    },
  ],
  // Three ranks
  [0, 1, 2].flatMap((i) =>
    pair(i === 1 ? deep : main, [
      [0, 0.46 - i * 0.3],
      [0.42, 0.1 - i * 0.3],
      [0.42, -0.06 - i * 0.3],
      [0, 0.3 - i * 0.3],
    ]),
  ),
  // Sand serpent
  [
    {
      color: main,
      pts: [
        [-0.1, 0.5],
        [0.3, 0.44],
        [0.4, 0.2],
        [0.14, -0.02],
        [0.24, -0.16],
        [0.1, -0.42],
        [-0.3, -0.46],
        [-0.12, -0.34],
        [0.04, -0.26],
        [0.02, -0.14],
        [-0.16, 0.06],
        [0.16, 0.22],
        [0.1, 0.32],
        [-0.22, 0.34],
      ],
    },
    { color: pale, pts: poly(8, 0.045, 0, 0.12, 0.38), lift: 1 },
  ],
  // Horned skull
  [
    {
      color: pale,
      pts: [
        [-0.24, 0.16],
        [0, 0.26],
        [0.24, 0.16],
        [0.27, -0.08],
        [0.13, -0.2],
        [0.11, -0.4],
        [-0.11, -0.4],
        [-0.13, -0.2],
        [-0.27, -0.08],
      ],
    },
    ...pair(main, [
      [0.16, 0.18],
      [0.34, 0.24],
      [0.4, 0.5],
      [0.5, 0.2],
      [0.36, 0.02],
      [0.26, 0.06],
    ]),
    ...pair(
      deep,
      [
        [0.05, -0.04],
        [0.19, 0.03],
        [0.18, -0.09],
        [0.09, -0.13],
      ],
      1,
    ),
  ],
]
export const emblemNames = [
  'None',
  'Rising wing',
  'Lane star',
  'Jackal mask',
  'Cog eye',
  'Crescent lance',
  'Three ranks',
  'Sand serpent',
  'Horned skull',
]
// The mark each side paints on walls and banners.
export const sideEmblem: Record<Side, number> = { republic: 2, separatist: 4, hunter: 3, free: 1, pirate: 8 }
export function emblemGeometry(n: number, places: { at: V3; size: number; rot: V3 }[]) {
  const f = new Facets()
  for (const { at, size, rot } of places) {
    const m = new T.Matrix4().compose(
      new T.Vector3(...at),
      new T.Quaternion().setFromEuler(new T.Euler(...rot)),
      new T.Vector3(size, size, size),
    )
    for (const s of emblems[n - 1] ?? []) {
      const pts = s.pts.map(([x, y]) => new T.Vector3(x, y, 0.004 + (s.lift ?? 0) * 0.006).applyMatrix4(m))
      for (const t of T.ShapeUtils.triangulateShape(
        s.pts.map(([x, y]) => new T.Vector2(x, y)),
        [],
      )) {
        const [a, b, c] = t.map((i) => pts[i]),
          [p, q, r] = t.map((i) => s.pts[i])
        const ccw = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]) > 0
        f.tri(a.toArray(), (ccw ? b : c).toArray(), (ccw ? c : b).toArray(), s.color, {
          rough: 0.5,
          metal: 0.1,
        })
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(f.p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(f.n, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(f.c, 3))
  g.setAttribute('surf', new T.Float32BufferAttribute(f.s, 3))
  return g
}
