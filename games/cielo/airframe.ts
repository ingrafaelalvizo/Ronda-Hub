import * as T from 'three'
import type { Root, World } from '../common/stage'
import { clamp } from '../common/net'
import type { Wire } from './jet'

const steel = 0x4d6378,
  dark = 0x1a2636,
  light = 0xe9ecea,
  glass = 0x163a4c

class Hull {
  positions: number[] = []
  colors: number[] = []
  private ink = new T.Color()
  face(color: number, a: T.Vector3, b: T.Vector3, c: T.Vector3) {
    const rgb = this.ink.setHex(color)
    this.positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
    for (let k = 0; k < 3; k++) this.colors.push(rgb.r, rgb.g, rgb.b)
  }
  // Flat outline of [x, y, z] corners with a thickness.
  slab(color: number, points: number[][], thick = 0.12, axis: 'x' | 'y' = 'y') {
    const lift = new T.Vector3(axis === 'x' ? thick / 2 : 0, axis === 'y' ? thick / 2 : 0, 0),
      top = points.map((p) => new T.Vector3(...p).add(lift)),
      low = points.map((p) => new T.Vector3(...p).sub(lift))
    for (let i = 2; i < top.length; i++) {
      this.face(color, top[0], top[i - 1], top[i])
      this.face(color, low[0], low[i], low[i - 1])
    }
    top.forEach((p, i) => {
      const k = (i + 1) % top.length
      this.face(color, p, low[i], low[k])
      this.face(color, p, low[k], top[k])
    })
  }
  profile(color: number, x: number, y: number, sections: number[][], sides = 14) {
    const rings = sections.map(([z, width, height, dy = 0]) =>
      Array.from({ length: sides }, (_, i) => {
        const a = (i * 2 * Math.PI) / sides
        return new T.Vector3(x + Math.sin(a) * width, y + height * Math.cos(a) + dy, z)
      }),
    )
    for (let i = 1; i < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        const a = rings[i - 1],
          b = rings[i],
          j = (k + 1) % sides
        this.face(color, a[k], a[j], b[j])
        this.face(color, a[k], b[j], b[k])
      }
  }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.computeVertexNormals()
    return g
  }
}
type Plan = {
  body: number[][]
  canopy: [number, number] // z, y
  wing: number[][] // x, z outline of the right wing
  tip: number[][]
  flap: number[] // inner x, outer x, hinge z, chord
  tail: number[] // inner x, outer x, z, chord
  fins: number[][][]
  engines: [number, number, number, number][] // x, y, z, radius
  intake: number
}
// Kestrel: canards and a broad delta. Vapor: long needle. Kodiak: straight wing with podded engines.
const plans: Plan[] = [
  {
    body: [
      [-6.6, 0.05, 0.05, -0.1],
      [-4.8, 0.42, 0.4],
      [-2.4, 0.78, 0.72],
      [0.6, 1.05, 0.66],
      [3.2, 0.86, 0.6],
      [4.3, 0.66, 0.6],
    ],
    canopy: [-2.7, 0.48],
    wing: [
      [0.7, -1.9],
      [4.5, 2.35],
      [4.5, 3.05],
      [0.8, 3.1],
    ],
    tip: [
      [4.5, 2.35],
      [5.3, 3.2],
      [5.3, 3.55],
      [4.5, 3.05],
    ],
    flap: [1.1, 4.3, 3.05, 0.8],
    tail: [0.75, 2.5, -3.3, 1.1],
    fins: [
      [
        [0, 0.5, 1.4],
        [0, 3.1, 3.7],
        [0, 3.1, 4.7],
        [0, 0.5, 4.3],
      ],
    ],
    engines: [[0, 0, 4.3, 0.62]],
    intake: -0.62,
  },
  {
    body: [
      [-8.6, 0.04, 0.04, -0.15],
      [-6, 0.36, 0.34, -0.05],
      [-3, 0.66, 0.6],
      [1, 1.1, 0.5],
      [4, 1.18, 0.46],
      [5.2, 0.95, 0.4],
    ],
    canopy: [-4.2, 0.34],
    wing: [
      [0.8, -2.8],
      [1.7, -0.6],
      [3.5, 3],
      [3.5, 3.9],
      [1, 3.6],
    ],
    tip: [
      [3.5, 3],
      [4.25, 4.3],
      [4.25, 4.75],
      [3.5, 3.9],
    ],
    flap: [1.3, 3.3, 3.7, 0.75],
    tail: [1.1, 2.9, 4.5, 1.2],
    fins: [
      [
        [0.95, 0.3, 2.3],
        [1.75, 2.3, 4.7],
        [1.75, 2.3, 5.5],
        [0.95, 0.3, 5],
      ],
      [
        [-0.95, 0.3, 2.3],
        [-1.75, 2.3, 4.7],
        [-1.75, 2.3, 5.5],
        [-0.95, 0.3, 5],
      ],
    ],
    engines: [
      [0.56, 0, 5.1, 0.48],
      [-0.56, 0, 5.1, 0.48],
    ],
    intake: -0.4,
  },
  {
    body: [
      [-6, 0.1, 0.12, -0.25],
      [-5.1, 0.62, 0.62, -0.1],
      [-3, 0.92, 0.98],
      [0.5, 0.95, 1],
      [3.4, 0.6, 0.66, 0.1],
      [5.6, 0.25, 0.3, 0.3],
    ],
    canopy: [-3.4, 0.76],
    wing: [
      [0.8, -1.35],
      [5.6, -0.75],
      [5.6, 0.9],
      [0.8, 1.35],
    ],
    tip: [
      [5.6, -0.75],
      [6.7, -0.15],
      [6.7, 0.75],
      [5.6, 0.9],
    ],
    flap: [1.4, 5.4, 1.2, 0.65],
    tail: [0.3, 2.7, 4.7, 1.35],
    fins: [
      [
        [2.7, -0.2, 4.2],
        [2.7, 2, 4.9],
        [2.7, 2, 5.9],
        [2.7, -0.2, 6],
      ],
      [
        [-2.7, -0.2, 4.2],
        [-2.7, 2, 4.9],
        [-2.7, 2, 5.9],
        [-2.7, -0.2, 6],
      ],
    ],
    engines: [
      [1.5, 1.15, 3.6, 0.66],
      [-1.5, 1.15, 3.6, 0.66],
    ],
    intake: 0,
  },
]
const flat = (points: number[][], d: number, y = 0) => points.map(([x, z]) => [x * d, y, z])
const cache = new Map<string, T.BufferGeometry>()
function hull(model: number, trim: number) {
  const key = model + ':' + trim
  let g = cache.get(key)
  if (g) return g
  const p = plans[model],
    h = new Hull(),
    base = [0xaebbc6, 0xd9dee2, 0x6f7d74][model]
  h.profile(base, 0, 0, p.body)
  h.profile(
    trim,
    0,
    0.03,
    p.body.slice(0, 2).map(([z, a, b, c = 0]) => [z, a * 1.03, b * 1.03, c]),
  )
  const [cz, cy] = p.canopy
  h.profile(glass, 0, cy, [
    [cz - 1.3, 0.04, 0.04],
    [cz - 0.6, 0.34, 0.36],
    [cz + 0.4, 0.38, 0.42],
    [cz + 1.7, 0.08, 0.06],
  ])
  h.profile(dark, 0, cy, [
    [cz + 0.28, 0.4, 0.44],
    [cz + 0.36, 0.4, 0.44],
  ])
  h.profile(trim, 0, p.body[3][2] * 0.92, [
    [cz + 1.6, 0.05, 0.05],
    [1, 0.24, 0.16],
    [3.6, 0.12, 0.08],
  ])
  for (const d of [-1, 1]) {
    h.slab(base, flat(p.wing, d), 0.17)
    const [a, b, c, e] = [p.wing[0], p.wing[1], p.wing.at(-2)!, p.wing.at(-1)!]
    const mix = (u: number[], v: number[], k: number) => [u[0] + (v[0] - u[0]) * k, u[1] + (v[1] - u[1]) * k]
    h.slab(trim, flat([mix(a, b, 0.62), mix(a, b, 0.86), mix(e, c, 0.86), mix(e, c, 0.62)], d), 0.2)
    h.slab(steel, flat([mix(a, b, 0.12), mix(a, b, 0.5), mix(e, c, 0.42), mix(e, c, 0.1)], d), 0.19)
    if (p.intake) {
      const w = p.body[2][1]
      h.profile(steel, d * w * 0.95, p.intake * 0.5, [
        [-1.6, 0.3, 0.34],
        [-1.4, 0.36, 0.4],
        [1.6, 0.4, 0.36],
        [3, 0.1, 0.2],
      ])
      h.profile(dark, d * w * 0.95, p.intake * 0.5, [
        [-1.62, 0.01, 0.01],
        [-1.61, 0.28, 0.32],
      ])
    }
    for (const k of [0.45, 0.72]) {
      const [x] = mix(a, b, k),
        z = mix(mix(a, b, k), mix(e, c, k), 0.4)[1]
      h.profile(
        light,
        d * x,
        -0.34,
        [
          [z - 1.5, 0.01, 0.01],
          [z - 1.1, 0.13, 0.13],
          [z + 1, 0.13, 0.13],
        ],
        8,
      )
      h.profile(
        trim,
        d * x,
        -0.34,
        [
          [z - 1.05, 0.145, 0.145],
          [z - 0.85, 0.145, 0.145],
        ],
        8,
      )
      h.slab(
        steel,
        [
          [d * x, -0.16, z - 0.5],
          [d * x, -0.3, z - 0.5],
          [d * x, -0.3, z + 0.6],
          [d * x, -0.16, z + 0.6],
        ],
        0.08,
        'x',
      )
    }
  }
  p.fins.forEach((f) => {
    h.slab(base, f, 0.13, 'x')
    const up = (a: number[], b: number[]) => a.map((v, i) => v + (b[i] - v) * 0.68)
    h.slab(trim, [up(f[0], f[1]), f[1], f[2], up(f[3], f[2])], 0.17, 'x')
  })
  for (const [x, y, z, r] of p.engines) {
    const pod = model === 2 ? 3.6 : 1.4
    h.profile(steel, x, y, [
      [z - pod, r * 0.8, r * 0.8],
      [z - pod + 0.3, r * 1.08, r * 1.08],
      [z - 0.8, r * 1.05, r * 1.05],
      [z, r * 0.84, r * 0.84],
    ])
    h.profile(dark, x, y, [
      [z, r * 0.84, r * 0.84],
      [z - 0.7, r * 0.5, r * 0.5],
      [z - 0.72, 0.01, 0.01],
    ])
    if (model === 2)
      h.profile(dark, x, y, [
        [z - pod + 0.02, 0.01, 0.01],
        [z - pod, r * 0.8, r * 0.8],
      ])
  }
  if (model === 2)
    h.profile(
      dark,
      0,
      -0.42,
      [
        [-6.9, 0.13, 0.13],
        [-5, 0.17, 0.17],
      ],
      8,
    )
  g = h.build()
  cache.set(key, g)
  return g
}
const paint = () =>
  new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.38,
    roughness: 0.36,
    side: T.DoubleSide,
    flatShading: false,
  })

export type Animate = (j: Wire, t: number, gear: number) => void
export function fighter(w: World, g: Root, model: number, trim: number): Animate {
  const p = plans[model],
    skin = paint(),
    base = [0xaebbc6, 0xd9dee2, 0x6f7d74][model]
  // Shared geometry outlives one scene, so every jet gets its own copy.
  w.mesh(g, hull(model, trim).clone(), skin)
  const panel = (parent: Root, color: number, points: number[][], thick = 0.13) => {
    const h = new Hull()
    h.slab(color, points, thick)
    return w.mesh(parent, h.build(), skin)
  }
  const flaps: Root[] = [],
    tails: Root[] = [],
    tips: T.Mesh[] = [],
    gears: Root[] = [],
    flames: T.Mesh<T.ConeGeometry, T.MeshBasicMaterial>[] = []
  for (const d of [-1, 1]) {
    const [x0, x1, z, chord] = p.flap,
      flap = w.group(g, 0, 0, z)
    panel(
      flap,
      trim,
      flat(
        [
          [x0, 0],
          [x1, 0],
          [x1, chord * 0.7],
          [x0, chord],
        ],
        d,
      ),
    )
    flaps.push(flap)
    const [a, b, tz, tc] = p.tail,
      tail = w.group(g, 0, 0.05, tz)
    panel(
      tail,
      base,
      flat(
        [
          [a, 0],
          [b, tc * 0.7],
          [b, tc * 1.25],
          [a, tc],
        ],
        d,
      ),
    )
    tails.push(tail)
    tips.push(panel(g, trim, flat(p.tip, d), 0.15))
    const leg = w.group(g, d * 1.1, -0.4, 1)
    w.part(leg, 0xcfd6da, 0, -0.6, 0, 0.13, 1.2, 0.13, 'tube')
    w.part(leg, dark, 0, -1.2, 0, 0.62, 0.24, 0.62, 'tube').rotation.z = Math.PI / 2
    gears.push(leg)
  }
  const nose = w.group(g, 0, -0.35, p.canopy[0] - 0.4)
  w.part(nose, 0xcfd6da, 0, -0.6, 0, 0.11, 1.2, 0.11, 'tube')
  w.part(nose, dark, 0, -1.25, 0, 0.5, 0.2, 0.5, 'tube').rotation.z = Math.PI / 2
  gears.push(nose)
  const lid = w.group(g, 0, p.body[3][2] * 0.95, 1.4)
  w.part(lid, trim, 0, 0, 0.6, 0.7, 0.08, 1.2)
  for (const [x, y, z, r] of p.engines)
    for (const inner of [0, 1]) {
      const m = new T.Mesh(
        new T.ConeGeometry(r * (inner ? 0.5 : 0.8), 1, 14, 1, true),
        new T.MeshBasicMaterial({
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
          side: T.DoubleSide,
        }),
      )
      m.rotation.x = Math.PI / 2
      m.position.set(x, y, z)
      m.userData.z = z - 0.2
      g.add(m)
      flames.push(m)
    }
  const lamps = [-1, 1].map((d) => {
    const at = p.tip[1]
    return w.part(g, d > 0 ? 0x3dff9a : 0xff3b3b, at[0] * d, 0.05, at[1], 0.2, 0.16, 0.3, 'orb', { glow: 4 })
  })
  return (j, t, gear) => {
    flames.forEach((m, i) => {
      const inner = i % 2,
        long =
          (j.burn ? 5.6 : j.brake ? 0.3 : 0.7 + j.throttle * 1.2) *
          (inner ? 0.68 : 1) *
          (1 + Math.sin(t * 71 + i * 2) * 0.09)
      m.scale.set(j.burn ? 1.15 : 1, long, j.burn ? 1.15 : 1)
      m.position.z = m.userData.z + long / 2
      m.material.color.setRGB(
        ...((j.burn ? (inner ? [3, 3, 4] : [0.5, 1, 3]) : inner ? [2.4, 1.5, 0.7] : [1.3, 0.4, 0.1]) as [
          number,
          number,
          number,
        ]),
      )
    })
    flaps.forEach(
      (f, i) =>
        (f.rotation.x = clamp(-j.wp * 0.32 + j.wr * 0.12 * (i ? 1 : -1), -0.55, 0.55) + (j.brake ? 0.35 : 0)),
    )
    const front = model === 0 ? -1 : 1
    tails.forEach(
      (f, i) => (f.rotation.x = clamp((-j.wp * 0.3 + j.wr * 0.07 * (i ? 1 : -1)) * front, -0.45, 0.45)),
    )
    lid.rotation.x += ((j.brake ? -0.95 : 0) - lid.rotation.x) * 0.2
    gears.forEach((q, i) => {
      q.visible = gear > 0.02
      q.rotation.x = (1 - gear) * 1.5 * (i === 2 ? -1 : 1)
    })
    tips[0].visible = lamps[0].visible = j.hp > 45
    tips[1].visible = lamps[1].visible = j.hp > 25
    skin.color.setScalar(j.hp > 60 ? 1 : 0.62 + j.hp * 0.006)
  }
}
export const wingTip = (model: number) => plans[model].tip[1]
