// Procedural car models. Every part choice changes the silhouette. Origin: ground level between the axles, nose at -z.
import * as T from 'three'
import { bodies, paints, specOf, springs, tyres, type Car } from './car'
import { Bag, Finishes, Kit, ball, drum, normals, pose, ring, skin, slab, turn, type Solid } from './mesh'
import { atlas, drawPaint, swatch } from './paint'

const { PI, sin, cos, abs, max, min, sqrt, hypot } = Math
type Points = [number, number][]
// Smooth curve through control points.
function curve(p: Points, z: number) {
  if (z <= p[0][0]) return p[0][1]
  const last = p.length - 1
  if (z >= p[last][0]) return p[last][1]
  let i = 0
  while (z > p[i + 1][0]) i++
  const [x0, y0] = p[i],
    [x1, y1] = p[i + 1],
    h = x1 - x0,
    t = (z - x0) / h
  const slope = (k: number) =>
    k <= 0 || k >= last
      ? k <= 0
        ? (p[1][1] - p[0][1]) / (p[1][0] - p[0][0])
        : (p[last][1] - p[last - 1][1]) / (p[last][0] - p[last - 1][0])
      : ((p[k + 1][1] - p[k][1]) / (p[k + 1][0] - p[k][0]) +
          (p[k][1] - p[k - 1][1]) / (p[k][0] - p[k - 1][0])) /
        2
  const a = slope(i) * h,
    b = slope(i + 1) * h,
    t2 = t * t,
    t3 = t2 * t
  return y0 * (2 * t3 - 3 * t2 + 1) + a * (t3 - 2 * t2 + t) + y1 * (3 * t2 - 2 * t3) + b * (t3 - t2)
}
type Cabin = {
  base: [number, number]
  roof: [number, number]
  y: number
  w: number
  top: number
  low: number
}
type Shape = {
  deck: Points // height of the hood, belt and tail line
  wide: Points // half width
  sill: number
  round: number // shoulder radius
  crown: number
  hump: number // fender height over the wheels
  cabin?: Cabin
  engine: [number, number] // position of the visible engine: z, y
  nose: number // height of the lamps
}
const shapes: Shape[] = [
  // Pebble
  {
    deck: [
      [-1.8, 0.62],
      [-1.6, 0.8],
      [-1.1, 0.92],
      [-0.7, 0.98],
      [0.4, 1],
      [1.4, 1.02],
      [1.8, 0.9],
    ],
    wide: [
      [-1.8, 0.7],
      [-1.5, 0.86],
      [-0.6, 0.9],
      [1, 0.92],
      [1.6, 0.88],
      [1.8, 0.78],
    ],
    sill: 0.24,
    round: 0.17,
    crown: 0.05,
    hump: 0.05,
    cabin: { base: [-0.92, 1.72], roof: [-0.38, 1.36], y: 1.56, w: 0.8, top: 0.64, low: 0.94 },
    engine: [-1.24, 0.92],
    nose: 0.72,
  },
  // Comet
  {
    deck: [
      [-2.12, 0.52],
      [-1.9, 0.68],
      [-1.3, 0.82],
      [-0.7, 0.89],
      [0.3, 0.93],
      [1.2, 0.99],
      [1.8, 0.97],
      [2.12, 0.86],
    ],
    wide: [
      [-2.12, 0.74],
      [-1.8, 0.89],
      [-1.3, 0.95],
      [-0.2, 0.91],
      [1.2, 0.97],
      [1.8, 0.93],
      [2.12, 0.82],
    ],
    sill: 0.23,
    round: 0.16,
    crown: 0.055,
    hump: 0.07,
    cabin: { base: [-0.82, 1.72], roof: [-0.16, 0.62], y: 1.36, w: 0.78, top: 0.58, low: 0.88 },
    engine: [-1.35, 0.86],
    nose: 0.62,
  },
  // Bruiser
  {
    deck: [
      [-2.3, 0.72],
      [-2.18, 0.86],
      [-1.5, 0.95],
      [-0.6, 0.99],
      [0.4, 0.99],
      [1.3, 1.02],
      [2.05, 1.03],
      [2.3, 0.92],
    ],
    wide: [
      [-2.3, 0.88],
      [-2.1, 0.96],
      [-1.4, 0.99],
      [0, 0.95],
      [1.4, 1.01],
      [2.1, 0.96],
      [2.3, 0.9],
    ],
    sill: 0.25,
    round: 0.12,
    crown: 0.04,
    hump: 0.06,
    cabin: { base: [-0.62, 1.5], roof: [-0.02, 0.92], y: 1.42, w: 0.82, top: 0.62, low: 0.97 },
    engine: [-1.4, 0.98],
    nose: 0.74,
  },
  // Arrow
  {
    deck: [
      [-2.28, 0.34],
      [-2.05, 0.5],
      [-1.4, 0.68],
      [-0.8, 0.62],
      [0, 0.66],
      [0.9, 0.8],
      [1.6, 0.86],
      [2.28, 0.74],
    ],
    wide: [
      [-2.28, 0.86],
      [-2, 0.96],
      [-1.35, 1.01],
      [-0.4, 0.88],
      [0.4, 0.92],
      [1.3, 1.02],
      [2.28, 0.93],
    ],
    sill: 0.17,
    round: 0.2,
    crown: 0.07,
    hump: 0.16,
    cabin: { base: [-0.95, 0.98], roof: [-0.3, 0.28], y: 1.1, w: 0.58, top: 0.34, low: 0.6 },
    engine: [1.08, 0.86],
    nose: 0.5,
  },
  // Dune
  {
    deck: [
      [-1.85, 0.46],
      [-1.6, 0.62],
      [-1, 0.76],
      [-0.55, 0.82],
      [0.3, 0.72],
      [0.9, 0.74],
      [1.25, 0.7],
    ],
    wide: [
      [-1.85, 0.34],
      [-1.4, 0.44],
      [-0.7, 0.68],
      [0.2, 0.74],
      [0.9, 0.66],
      [1.25, 0.5],
    ],
    sill: 0.27,
    round: 0.15,
    crown: 0.04,
    hump: 0,
    engine: [1.42, 0.66],
    nose: 0.62,
  },
  // Hauler
  {
    deck: [
      [-2.35, 0.84],
      [-2.2, 0.99],
      [-1.6, 1.05],
      [-0.9, 1.09],
      [0.4, 1.08],
      [0.62, 1.06],
      [2.2, 1.06],
      [2.35, 1.02],
    ],
    wide: [
      [-2.35, 0.86],
      [-2.1, 0.95],
      [-1.4, 0.98],
      [0, 0.95],
      [1.4, 0.98],
      [2.35, 0.94],
    ],
    sill: 0.32,
    round: 0.1,
    crown: 0.03,
    hump: 0.05,
    cabin: { base: [-1.0, 0.56], roof: [-0.5, 0.44], y: 1.76, w: 0.84, top: 0.72, low: 1.04 },
    engine: [-1.5, 1.07],
    nose: 0.86,
  },
]
// Geometry with atlas coordinates for the paint material.
class Paint extends Bag {
  uv: number[] = []
  half = 2.2
  flat(s: Solid, m: T.Matrix4, color: keyof typeof swatch = 'base') {
    this.put(s, 0xffffff, m)
    for (let i = 0; i < s.p.length / 3; i++) this.uv.push(swatch[color] / atlas, (atlas - 8) / atlas)
  }
  // Project the decals from above or from the side.
  wrap(s: Solid, roof: boolean) {
    this.put(s, 0xffffff)
    for (let i = 0; i < s.p.length; i += 3)
      this.uv.push(...project(s.p[i], s.p[i + 1], s.p[i + 2], this.half, roof))
  }
  build() {
    const g = super.build()
    g.deleteAttribute('color')
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    return g
  }
}
function project(x: number, y: number, z: number, half: number, roof: boolean) {
  const along = (z + half) / (2 * half)
  if (roof) return [along, 0.25 - (x / 1.1) * 0.24]
  const up = 0.25 * (1 - min(1, max(0, y / 1.25)))
  return x > 0 ? [1 - along, 0.5 + up] : [along, 0.75 + up]
}
function shell(b: Paint, dark: Bag, shape: Shape, half: number, axle: number, wheel: number) {
  const arch = wheel + 0.075,
    zs = new Set<number>()
  for (let i = 0; i <= 34; i++) zs.add(-half + (2 * half * i) / 34)
  for (const c of [-axle, axle])
    for (const k of [-1.001, -0.999, -0.93, -0.78, -0.55, -0.28, 0, 0.28, 0.55, 0.78, 0.93, 0.999, 1.001])
      zs.add(c + k * arch)
  const first = shape.deck[0][0],
    last = shape.deck.at(-1)![0]
  const list = [...zs].filter((z) => z >= first && z <= last).sort((a, b) => a - b)
  if (list[0] !== first) list.unshift(first)
  if (list.at(-1) !== last) list.push(last)
  const side: number[][][] = [[], []],
    roof: number[][] = []
  for (const z of list) {
    let y = curve(shape.deck, z),
      w = curve(shape.wide, z),
      floor = shape.sill
    let lift = 0
    for (const c of [-axle, axle]) {
      const d = abs(z - c)
      if (d < arch) floor = max(floor, wheel + sqrt(arch * arch - d * d) - 0.02)
      const f = max(0, 1 - (d / (arch * 1.7)) ** 2)
      lift = max(lift, f * f * (3 - 2 * f))
    }
    w += lift * 0.045
    const shoulder = max(y, y + lift * shape.hump),
      r = min(shape.round, (shoulder - floor) * 0.6)
    // Tuck the nose and tail under.
    const end = max(0, (abs(z) - half * 0.86) / (half * 0.14))
    floor += end * end * 0.06
    const half0: number[][] = []
    for (const [k, x] of [
      [0, 0.955],
      [0.14, 0.985],
      [0.42, 1],
      [0.72, 1],
      [1, 0.985],
    ])
      half0.push([w * x, floor + (shoulder - r - floor) * k])
    const top: number[][] = []
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * (PI / 2)
      top.push([w * 0.985 - r + cos(a) * r, shoulder - r + sin(a) * r])
    }
    const inner = w * 0.985 - r
    for (const k of [0.8, 0.55, 0.28, 0])
      top.push([inner * k, y + (shoulder - y) * max(0, (k - 0.35) / 0.65) ** 1.5 + shape.crown * (1 - k * k)])
    side[0].push(...half0.map(([x, h]) => [x, h, z]))
    side[1].push(...half0.map(([x, h]) => [-x, h, z]))
    roof.push(
      ...top.map(([x, h]) => [x, h, z]),
      ...top
        .slice(0, -1)
        .reverse()
        .map(([x, h]) => [-x, h, z]),
    )
  }
  // Shared normals across the seam between side and roof.
  const grid = (pts: number[][], w: number, flip: boolean): Solid => {
    const i: number[] = []
    for (let a = 0; a < list.length - 1; a++)
      for (let c = 0; c < w - 1; c++) {
        const q = a * w + c
        if (flip) i.push(q, q + w, q + 1, q + 1, q + w, q + w + 1)
        else i.push(q, q + 1, q + w, q + 1, q + w + 1, q + w)
      }
    return { p: pts.flat(), n: [], i }
  }
  const parts = [grid(side[0], 5, false), grid(side[1], 5, true), grid(roof, 19, false)]
  weld(parts)
  b.wrap(parts[0], false)
  b.wrap(parts[1], false)
  b.wrap(parts[2], true)
  // Nose and tail panels
  for (const [k, dir] of [
    [0, -1],
    [list.length - 1, 1],
  ] as const) {
    const edge = [
      ...side[1].slice(k * 5, k * 5 + 5),
      ...roof.slice(k * 19, k * 19 + 19).reverse(),
      ...side[0].slice(k * 5, k * 5 + 5).reverse(),
    ]
    const z = list[k],
      y0 = min(...edge.map((p) => p[1])),
      y1 = max(...edge.map((p) => p[1]))
    const inner = edge.map(([x, y]) => [x * 0.9, y0 + (y - y0) * 0.86 + (y1 - y0) * 0.05, z + dir * 0.05])
    const s = skin([edge, inner], { caps: true, flip: dir > 0 })
    b.wrap(s, false)
  }
  // Belly and wheel wells
  dark.box(0x14171f, 0, shape.sill + 0.09, 0, curve(shape.wide, 0) * 1.7, 0.16, half * 1.72, { r: 0.05 })
  for (const c of [-axle, axle])
    dark.put(drum(arch + 0.02, arch + 0.02, 1.25, 20, 0), 0x0d1017, pose(0, wheel, c, { rz: PI / 2 }))
}
function weld(parts: Solid[]) {
  const sum = new Map<string, number[]>(),
    key = (p: number[], k: number) => [p[k], p[k + 1], p[k + 2]].map((v) => Math.round(v * 2000)).join()
  for (const s of parts) {
    s.n = normals(s.p, s.i)
    for (let k = 0; k < s.p.length; k += 3) {
      const q = key(s.p, k),
        a = sum.get(q) ?? [0, 0, 0]
      a[0] += s.n[k]
      a[1] += s.n[k + 1]
      a[2] += s.n[k + 2]
      sum.set(q, a)
    }
  }
  for (const s of parts)
    for (let k = 0; k < s.p.length; k += 3) {
      const a = sum.get(key(s.p, k))!,
        l = hypot(...a) || 1
      s.n[k] = a[0] / l
      s.n[k + 1] = a[1] / l
      s.n[k + 2] = a[2] / l
    }
}
const rounded = (z0: number, z1: number, w: number, y: number, r: number) => {
  // Rounded rectangle in plan, 6 points per corner.
  const out: number[][] = []
  for (const [cx, cz, a0] of [
    [w - r, z1 - r, 0],
    [-w + r, z1 - r, 1],
    [-w + r, z0 + r, 2],
    [w - r, z0 + r, 3],
  ])
    for (let i = 0; i < 6; i++) {
      const a = (a0 + i / 5) * (PI / 2)
      out.push([cx + cos(a) * r, y, cz + sin(a) * r])
    }
  return out
}
function cabin(k: Kit, b: Paint, c: Cabin) {
  const at = (t: number) => {
    const e = t ** 1.12
    return rounded(
      c.base[0] + (c.roof[0] - c.base[0]) * e,
      c.base[1] + (c.roof[1] - c.base[1]) * e,
      c.w + (c.top - c.w) * t,
      c.low - 0.05 + (c.y - c.low) * t,
      0.16 + 0.05 * t,
    )
  }
  k.glass.put(skin([0, 0.25, 0.5, 0.75, 0.92].map(at), { caps: false }), 0x1b2f42)
  // Roof panel with a rolled edge
  const edge = at(0.9),
    rim = at(0.98),
    mid = [(c.roof[0] + c.roof[1]) / 2, c.y] as const
  const shrink = (f: number, y: number) => rim.map(([x, , z]) => [x * f, y, mid[0] + (z - mid[0]) * f])
  b.wrap(
    skin(
      [
        edge.map(([x, y, z]) => [x * 1.012, y, mid[0] + (z - mid[0]) * 1.01]),
        rim.map(([x, , z]) => [x, c.y - 0.018, z]),
        shrink(0.93, c.y + 0.014),
        shrink(0.6, c.y + 0.036),
        shrink(0.02, c.y + 0.044),
      ],
      { caps: false },
    ),
    true,
  )
  // Pillars follow the corners. The side window gets a middle post.
  const post = (i: number, r: number) => {
    const p = [0, 0.3, 0.6, 0.93].map((t) => at(t)[i])
    for (let n = 0; n < 3; n++) {
      const [s, m] = barOf(p[n], p[n + 1], r)
      b.flat(s, m)
    }
  }
  for (const i of [2, 9, 14, 21]) post(i, 0.034)
  const z = c.roof[0] + (c.roof[1] - c.roof[0]) * 0.62
  for (const s of [-1, 1]) {
    const low = [s * (c.w + 0.004), c.low - 0.04, z + 0.12],
      high = [s * (c.top + 0.008), c.y - 0.07, z]
    const [bar, m] = barOf(low, high, 0.036)
    b.flat(bar, m)
  }
}
function barOf(a: number[], b: number[], r: number): [Solid, T.Matrix4] {
  const from = new T.Vector3(...a),
    to = new T.Vector3(...b),
    d = to.clone().sub(from),
    l = d.length()
  return [
    drum(r, r, 1, 8, 0),
    new T.Matrix4().compose(
      from.add(to).multiplyScalar(0.5),
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()),
      new T.Vector3(1, l, 1),
    ),
  ]
}
const chrome = 0xd9dfe6,
  steel = 0x8d97a5,
  black = 0x15181f,
  coal = 0x262b36,
  gold = 0xf2b632
export type Wheel = { hub: T.Group; spin: T.Group; side: number; axle: number }
export class Model {
  root = new T.Group()
  body = new T.Group() // moves with the springs
  wheels: Wheel[] = []
  key = new T.Group()
  fan?: T.Group
  hat = new T.Group()
  prop?: T.Group
  radius: number
  exhaust: T.Vector3[] = []
  half: number
  tall: number
  private canvas = document.createElement('canvas')
  private map: T.CanvasTexture
  paint: T.MeshPhysicalMaterial
  stop: T.MeshBasicMaterial
  disc: T.MeshStandardMaterial
  constructor(
    public car: Car,
    readonly finishes: Finishes,
    reflect?: T.Texture,
  ) {
    this.canvas.width = this.canvas.height = atlas
    this.map = new T.CanvasTexture(this.canvas)
    this.map.colorSpace = T.SRGBColorSpace
    this.map.flipY = false
    this.map.anisotropy = 4
    this.paint = new T.MeshPhysicalMaterial({
      map: this.map,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      roughness: 0.36,
      envMap: reflect ?? null,
    })
    this.stop = new T.MeshBasicMaterial({ color: 0xff2a1c })
    this.disc = new T.MeshStandardMaterial({
      color: 0xa3abb5,
      metalness: 0.85,
      roughness: 0.35,
      emissive: 0xff3a08,
      emissiveIntensity: 0,
    })
    this.radius = specOf(car).radius
    this.half = bodies[car.body].length / 2
    this.tall = shapes[car.body].cabin?.y ?? 1.5
    this.root.add(this.body)
    this.assemble()
    this.respray(car)
  }
  respray(car: Car) {
    this.car = car
    const g = this.canvas.getContext('2d')!
    drawPaint(g, car)
    this.map.needsUpdate = true
    const m = this.paint
    m.clearcoat = car.finish === 2 ? 0 : 1
    m.roughness = [0.38, 0.3, 0.7, 0.16][car.finish]
    m.metalness = [0, 0.55, 0, 0.3][car.finish]
    m.envMapIntensity = [1.05, 1.5, 0.5, 1.5][car.finish]
  }
  private assemble() {
    const { car } = this,
      info = bodies[car.body],
      shape = shapes[car.body],
      k = new Kit(this.finishes),
      b = new Paint(),
      axle = info.base / 2,
      half = this.half,
      wheel = 0.36,
      spec = specOf(car)
    b.half = half
    // The shell is modelled around the standard wheel, then raised with the suspension.
    const lift = this.radius - wheel + (car.ride - 50) * 0.0016 + springs[car.spring].ride * 0.8
    this.body.position.y = lift
    if (car.body === 4) buggy(k, b, shape, half, axle)
    else {
      shell(b, k.matte, shape, half, axle, wheel)
      cabin(k, b, shape.cabin!)
    }
    this.face(k, b, shape, half)
    if (car.body === 5) bed(k, b)
    this.engine(k, b, shape)
    this.pipes(k, shape, half)
    this.aero(k, b, shape, half)
    k.build(this.body)
    const skinMesh = new T.Mesh(b.build(), this.paint)
    skinMesh.castShadow = skinMesh.receiveShadow = true
    this.body.add(skinMesh)
    this.wind(half, shape)
    this.topper(shape)
    for (let i = 0; i < 4; i++) this.wheel(i, spec.half, axle, spec)
  }
  private face(k: Kit, b: Paint, s: Shape, half: number) {
    const { body } = this.car,
      y = s.nose,
      w = curve(s.wide, -half + 0.12),
      stop = new Bag()
    const lamp = (x: number, r: number, z = -half + 0.02) => {
      for (const d of [-1, 1]) {
        k.metal.put(drum(r * 1.22, r * 1.22, 0.1, 20, 0.02), chrome, pose(d * x, y, z, { rx: PI / 2 }))
        k.glow.put(
          turn(
            [
              [0, 0.05],
              [r * 0.8, 0.035],
              [r, 0],
            ],
            20,
          ),
          0xfff0c8,
          pose(d * x, y, z - 0.05, { rx: -PI / 2 }),
        )
      }
    }
    if (body === 0) {
      lamp(0.52, 0.15)
      k.matte.box(black, 0, 0.5, -half - 0.03, 0.62, 0.15, 0.06)
      k.metal.box(chrome, 0, 0.5, -half - 0.055, 0.66, 0.03, 0.04)
    } else if (body === 1) {
      for (const d of [-1, 1]) {
        k.matte.box(black, d * 0.53, y, -half + 0.06, 0.4, 0.13, 0.16, { ry: d * 0.22 })
        k.glow.box(0xfff3d2, d * 0.53, y + 0.012, -half + 0.0, 0.34, 0.06, 0.08, { ry: d * 0.22 })
      }
      k.matte.box(black, 0, 0.4, -half - 0.01, 1.05, 0.16, 0.1)
      k.matte.box(coal, 0, 0.29, -half + 0.02, 1.4, 0.06, 0.18)
    } else if (body === 2) {
      k.matte.box(black, 0, y - 0.02, -half - 0.015, 1.62, 0.22, 0.08)
      for (let i = -5; i <= 5; i++) k.metal.box(steel, i * 0.075, y - 0.02, -half - 0.05, 0.02, 0.18, 0.03)
      for (const d of [-1, 1])
        for (const x of [0.52, 0.71]) {
          k.metal.put(
            drum(0.1, 0.1, 0.06, 18, 0.015),
            chrome,
            pose(d * x, y - 0.02, -half - 0.05, { rx: PI / 2 }),
          )
          k.glow.put(
            drum(0.075, 0.075, 0.03, 16, 0.01),
            0xfff0c8,
            pose(d * x, y - 0.02, -half - 0.085, { rx: PI / 2 }),
          )
        }
      k.metal.box(chrome, 0, 0.47, -half - 0.05, 1.78, 0.13, 0.12, { r: 0.05 })
    } else if (body === 3) {
      for (const d of [-1, 1]) {
        k.glass.box(0x141a24, d * 0.66, y + 0.02, -half + 0.2, 0.36, 0.12, 0.34, { rx: 0.42, ry: d * -0.12 })
        for (const n of [0, 1, 2])
          k.glow.box(0xe9fbff, d * (0.56 + n * 0.1), y + 0.05 + n * 0.012, -half + 0.13, 0.055, 0.04, 0.12, {
            rx: 0.42,
          })
      }
      k.matte.box(coal, 0, 0.17, -half - 0.02, 1.9, 0.045, 0.42)
      k.matte.box(black, 0, 0.32, -half + 0.0, 0.7, 0.1, 0.1)
    } else if (body === 5) {
      k.matte.box(black, 0, y, -half - 0.01, 1.5, 0.24, 0.08)
      k.metal.box(steel, 0, y, -half - 0.05, 1.0, 0.045, 0.05)
      for (const d of [-1, 1]) {
        k.metal.box(chrome, d * 0.66, y, -half - 0.03, 0.3, 0.2, 0.08)
        k.glow.box(0xfff0c8, d * 0.66, y, -half - 0.07, 0.23, 0.14, 0.03)
      }
      k.matte.box(coal, 0, 0.54, -half - 0.08, 1.86, 0.2, 0.2, { r: 0.06 })
      k.toy.bar(0xe0452e, [-0.5, 0.5, -half - 0.16], [-0.5, 0.62, -half - 0.24], 0.035)
      k.toy.bar(0xe0452e, [0.5, 0.5, -half - 0.16], [0.5, 0.62, -half - 0.24], 0.035)
    }
    // Tail lamps
    const z = body === 4 ? 1.27 : half + 0.03,
      h = body === 4 ? 0.6 : curve(s.deck, half) - 0.16
    if (body === 3 || body === 1) stop.box(0xffffff, 0, h, z + 0.02, w * 1.72, 0.055, 0.06)
    else if (body === 2)
      for (const d of [-1, 1])
        for (const n of [0, 1, 2]) stop.box(0xffffff, d * (0.42 + n * 0.17), h, z + 0.02, 0.13, 0.13, 0.05)
    else
      for (const d of [-1, 1])
        stop.put(
          drum(0.09, 0.09, 0.07, 16, 0.02),
          0xffffff,
          pose(d * (body === 4 ? 0.42 : w * 0.82), h, z + 0.01, { rx: PI / 2 }),
        )
    const m = new T.Mesh(stop.build(), this.stop)
    this.body.add(m)
    if (body !== 4) {
      k.matte.box(black, 0, s.sill + 0.12, half - 0.02, w * 1.78, 0.2, 0.16, { r: 0.05 })
      // Mirrors, handles and door lines
      const c = s.cabin!
      if (body !== 3)
        for (const d of [-1, 1]) {
          b.flat(
            slab(0.16, 0.11, 0.12, 0.04),
            pose(d * (c.w + 0.2), c.low + 0.1, c.base[0] + 0.36, { ry: d * 0.2 }),
            'second',
          )
          k.matte.box(black, d * (c.w + 0.1), c.low + 0.05, c.base[0] + 0.38, 0.14, 0.035, 0.05)
          k.metal.box(chrome, d * (curve(s.wide, 0.35) + 0.008), c.low - 0.14, 0.42, 0.02, 0.03, 0.15)
        }
      for (const d of [-1, 1])
        k.matte.box(
          black,
          d * (curve(s.wide, 0) + 0.004),
          s.sill + 0.07,
          0,
          0.05,
          0.1,
          axleGap(this.car) - 0.86,
        )
    }
  }
  private engine(k: Kit, b: Paint, s: Shape) {
    const { car } = this,
      [z, y] = s.engine,
      rear = z > 0,
      n = car.engine
    if (car.body === 4) {
      // The buggy shows its engine block behind the seats.
      k.metal.box(steel, 0, y, z, 0.52, 0.3, 0.42, { r: 0.05 })
      k.matte.box(coal, 0, y - 0.2, z, 0.4, 0.2, 0.5)
      for (const d of [-1, 1])
        k.metal.put(drum(0.11, 0.11, 0.34, 14), 0xb9c0ca, pose(d * 0.3, y + 0.06, z, { rz: d * 0.9 }))
    }
    if (n === 0) for (const x of [-0.18, 0, 0.18]) k.matte.box(black, x, y + 0.035, z, 0.09, 0.03, 0.34)
    else if (n === 1) {
      b.flat(slab(0.5, 0.13, 0.5, 0.06), pose(0, y + 0.06, z, { rx: rear ? -0.08 : 0.08 }))
      k.matte.box(black, 0, y + 0.075, z - 0.25, 0.4, 0.075, 0.04)
      k.metal.put(
        turn(
          [
            [0.05, -0.06],
            [0.13, -0.05],
            [0.15, 0],
            [0.13, 0.05],
            [0.05, 0.06],
          ],
          20,
        ),
        0xbfc7d1,
        pose(0.34, y + 0.06, z + 0.16, { rz: PI / 2 }),
      )
    } else if (n === 2) {
      for (const d of [-1, 1]) {
        k.matte.box(black, d * 0.27, y + 0.03, z, 0.24, 0.04, 0.44)
        for (let i = 0; i < 4; i++)
          k.metal.box(steel, d * 0.27, y + 0.055, z - 0.16 + i * 0.11, 0.24, 0.02, 0.035, { rx: 0.5 })
      }
    } else if (n === 3) {
      // Blower and butterfly scoop through the hood
      k.matte.box(black, 0, y + 0.02, z, 0.62, 0.06, 0.66)
      k.metal.box(0xc4ccd6, 0, y + 0.13, z + 0.02, 0.4, 0.2, 0.52, { r: 0.04 })
      for (let i = 0; i < 6; i++) k.metal.box(steel, 0, y + 0.14, z - 0.2 + i * 0.09, 0.44, 0.16, 0.025)
      k.toy.box(0xe33d2a, 0, y + 0.31, z, 0.44, 0.17, 0.42, { r: 0.05 })
      k.matte.box(black, 0, y + 0.315, z - 0.2, 0.36, 0.11, 0.05)
      for (const x of [-0.1, 0.1])
        k.metal.put(drum(0.045, 0.045, 0.03, 12, 0.01), gold, pose(x, y + 0.315, z - 0.235, { rx: PI / 2 }))
    } else if (n === 4) {
      k.matte.box(black, 0, y + 0.015, z, 0.56, 0.05, 0.72)
      for (const d of [-1, 1]) {
        k.toy.box(0xd83a2b, d * 0.2, y + 0.05, z, 0.14, 0.08, 0.66, { r: 0.03 })
        for (let i = 0; i < 5; i++)
          k.metal.put(
            turn(
              [
                [0.03, 0],
                [0.034, 0.09],
                [0.06, 0.14],
                [0.066, 0.145],
                [0.05, 0.13],
                [0.026, 0.09],
              ],
              14,
            ),
            chrome,
            pose(d * 0.13, y + 0.07, z - 0.26 + i * 0.13),
          )
      }
    } else {
      k.glass.box(0x10202c, 0, y + 0.03, z, 0.6, 0.06, 0.6, { r: 0.03 })
      k.glow.put(ring(0.17, 0.016, 24, 6), 0x5ff2ff, pose(0, y + 0.065, z))
      for (const d of [-1, 1]) k.glow.box(0x5ff2ff, d * 0.25, y + 0.065, z, 0.018, 0.014, 0.5)
      k.glow.box(0xfff27a, 0, y + 0.067, z, 0.045, 0.012, 0.18, { ry: 0.5 })
    }
  }
  private pipes(k: Kit, s: Shape, half: number) {
    const { car } = this,
      z = (car.body === 4 ? 1.62 : half) + 0.03,
      y = s.sill + (car.body === 4 ? 0.16 : 0.1)
    const pipe = (x: number, h: number, r: number) => {
      k.metal.put(
        turn(
          [
            [r * 0.78, -0.12],
            [r, -0.12],
            [r, 0.12],
            [r * 0.78, 0.12],
            [r * 0.78, 0.02],
            [0, 0.02],
          ],
          16,
        ),
        chrome,
        pose(x, h, z, { rx: PI / 2 }),
      )
      this.exhaust.push(new T.Vector3(x, h, z + 0.14))
    }
    if (car.engine === 5) {
      for (const d of [-1, 1]) k.glow.box(0x5ff2ff, d * 0.5, y, z + 0.045, 0.4, 0.03, 0.03)
      return
    }
    const g = car.gearbox
    if (g === 0) pipe(0.56, y, 0.07)
    else if (g === 1) for (const d of [-1, 1]) pipe(d * 0.56, y, 0.06)
    else if (g === 2) for (const d of [-1, 1]) pipe(d * 0.1, y + 0.02, 0.075)
    else if (g === 3) for (const d of [-1, 1]) for (const x of [0.42, 0.58]) pipe(d * x, y, 0.055)
    else
      for (const d of [-1, 1]) {
        const x = curve(s.wide, 0.3) + 0.03
        k.metal.bar(chrome, [d * x, s.sill + 0.02, -0.55], [d * x, s.sill + 0.02, 0.62], 0.05, 12)
        this.exhaust.push(new T.Vector3(d * (x + 0.02), s.sill + 0.02, 0.68))
      }
    if (g > 1 && car.body !== 4)
      for (let i = -3; i <= 3; i++)
        k.matte.box(coal, i * 0.19, s.sill + 0.02, z - 0.12, 0.022, 0.16, 0.34, { rx: -0.25 })
  }
  private aero(k: Kit, b: Paint, s: Shape, half: number) {
    const { car } = this,
      n = car.aero,
      buggyCar = car.body === 4,
      tail = buggyCar ? 1.3 : half,
      deck = buggyCar ? 1.2 : curve(s.deck, tail - 0.12) + s.crown,
      w = buggyCar ? 0.72 : curve(s.wide, tail - 0.2)
    if (n === 0) return
    if (n !== 2 && !buggyCar) {
      // Splitter and skirts
      const wide = curve(s.wide, -half + 0.2)
      b.flat(slab(wide * 2 + 0.06, 0.035, 0.3, 0.015), pose(0, s.sill - 0.035, -half + 0.05), 'second')
      for (const d of [-1, 1])
        b.flat(
          slab(0.05, 0.07, axleGap(car) - 0.8, 0.02),
          pose(d * (curve(s.wide, 0) + 0.035), s.sill - 0.01, 0),
          'second',
        )
    } else if (buggyCar) b.flat(slab(0.95, 0.03, 0.3, 0.012), pose(0, 0.6, -1.86, { rx: 0.2 }), 'second')
    if (n === 1)
      b.flat(slab(w * 1.5, 0.05, 0.16, 0.02), pose(0, deck + 0.025, tail - 0.1, { rx: -0.2 }), 'second')
    if (n === 2) {
      const [a, m] = [
        skin(
          [-1, -0.6, 0, 0.6, 1].map((t) => [
            [t * w * 0.96, deck - 0.06, tail - 0.42],
            [t * w * 0.98, deck + 0.02 + 0.16 * (1 - t ** 4), tail + 0.06],
            [t * w * 0.98, deck + 0.0, tail + 0.05],
          ]),
          {},
        ),
        pose(),
      ]
      b.flat(a, m)
    }
    if (n === 3 || n === 4) {
      const span = w * 2 + 0.06,
        high = deck + (n === 3 ? 0.3 : 0.26)
      const foil = (y: number, chord: number, lean: number) => {
        const p = [
          [-0.5, 0.0],
          [-0.42, 0.055],
          [-0.1, 0.075],
          [0.5, 0.012],
          [0.5, -0.004],
          [0, 0.012],
        ].map(([z, y]) => [z * chord, y])
        b.flat(
          skin(
            [-span / 2, span / 2].map((x) => p.map(([z, y]) => [x, y, z])),
            {},
          ),
          pose(0, y, tail - 0.1, { rx: lean }),
          'second',
        )
      }
      foil(high, 0.4, -0.16)
      if (n === 4) foil(high + 0.24, 0.34, -0.3)
      for (const d of [-1, 1]) {
        b.flat(
          slab(0.03, n === 3 ? 0.2 : 0.46, 0.44, 0.012),
          pose((d * span) / 2, high + (n === 3 ? 0.03 : 0.12), tail - 0.1),
        )
        k.matte.box(black, d * w * 0.5, (deck + high) / 2, tail - 0.16, 0.035, high - deck + 0.08, 0.12, {
          rx: -0.2,
        })
      }
    }
    if (n === 5) {
      const y = buggyCar ? 1 : s.sill + 0.32
      k.matte.put(drum(0.33, 0.33, 0.16, 28, 0.03), coal, pose(0, y, tail + 0.06, { rx: PI / 2 }))
      k.metal.put(ring(0.31, 0.03, 28, 8), gold, pose(0, y, tail + 0.14, { rx: PI / 2 }))
      this.fan = new T.Group()
      const f = new Kit(this.finishes)
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * PI * 2
        f.toy.box(0xf4efe2, cos(a) * 0.17, sin(a) * 0.17, 0, 0.24, 0.07, 0.015, { rz: a, rx: 0 })
      }
      f.metal.put(drum(0.06, 0.06, 0.06, 14), gold, pose(0, 0, 0.01, { rx: PI / 2 }))
      f.build(this.fan, { cast: false })
      this.fan.position.set(0, y, tail + 0.15)
      this.body.add(this.fan)
    }
  }
  // The brass key on the tail turns while the spring charges and unwinds during a boost.
  private wind(half: number, s: Shape) {
    const k = new Kit(this.finishes),
      buggyCar = this.car.body === 4,
      z = buggyCar ? 1.66 : half,
      y = buggyCar ? 0.98 : this.car.aero === 5 ? s.sill + 0.32 : curve(s.deck, half) - 0.06
    k.metal.put(drum(0.032, 0.032, 0.34, 12), gold, pose(0, 0, 0.15, { rx: PI / 2 }))
    k.metal.put(drum(0.065, 0.065, 0.07, 14), 0xd79a22, pose(0, 0, 0.3, { rx: PI / 2 }))
    for (const d of [-1, 1])
      k.metal.put(ring(0.115, 0.034, 20, 8), gold, pose(d * 0.165, 0, 0.32, { rx: PI / 2, sz: 1.15 }))
    k.build(this.key)
    this.key.position.set(0, y, z)
    this.body.add(this.key)
  }
  private topper(s: Shape) {
    const n = this.car.topper,
      k = new Kit(this.finishes),
      c = s.cabin,
      y = c ? c.y + 0.03 : 1.62,
      z = c ? (c.roof[0] + c.roof[1]) / 2 : 0.28
    this.hat.position.set(0, y, z)
    this.body.add(this.hat)
    if (n === 1) {
      const yellow = 0xffce2e
      k.toy.put(ball(), yellow, pose(0, 0.17, 0.03, { sx: 0.42, sy: 0.34, sz: 0.56 }))
      k.toy.put(ball(), yellow, pose(0, 0.44, -0.14, { s: 0.31 }))
      k.toy.put(ball(), 0xff8420, pose(0, 0.41, -0.31, { sx: 0.17, sy: 0.06, sz: 0.16 }))
      for (const d of [-1, 1]) {
        k.toy.put(ball(10, 6), 0x14161c, pose(d * 0.085, 0.49, -0.265, { s: 0.05 }))
        k.toy.put(ball(), 0xffb91f, pose(d * 0.2, 0.2, 0.08, { sx: 0.1, sy: 0.2, sz: 0.34, rz: d * 0.3 }))
      }
      k.toy.put(
        turn(
          [
            [0.1, 0],
            [0, 0.2],
          ],
          12,
        ),
        yellow,
        pose(0, 0.2, 0.3, { rx: 0.9 }),
      )
    } else if (n === 2) {
      k.toy.put(
        turn(
          [
            [0, 0],
            [0.46, 0.01],
            [0.5, 0.05],
            [0.44, 0.07],
            [0, 0.06],
          ],
          28,
        ),
        0xd98f3c,
        pose(0, 0.03, 0, { rx: 0.05 }),
      )
      k.toy.put(drum(0.42, 0.42, 0.03, 28, 0.01), 0xffd257, pose(0, 0.095, 0))
      for (let i = 0; i < 9; i++)
        k.toy.put(
          drum(0.06, 0.06, 0.02, 14, 0.008),
          0xd23a2a,
          pose(cos(i * 2.4) * (0.1 + i * 0.03), 0.118, sin(i * 2.4) * (0.1 + i * 0.03)),
        )
      for (let i = 0; i < 7; i++)
        k.toy.put(
          ball(8, 5),
          0x4c9a3b,
          pose(cos(i * 1.7 + 1) * 0.28, 0.115, sin(i * 1.7 + 1) * 0.28, {
            sx: 0.08,
            sy: 0.02,
            sz: 0.04,
            ry: i,
          }),
        )
    } else if (n === 3) {
      k.metal.put(
        turn(
          [
            [0.24, 0],
            [0.27, 0],
            [0.28, 0.14],
            [0.25, 0.14],
            [0.24, 0],
          ],
          24,
        ),
        gold,
        pose(),
      )
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * PI * 2
        k.metal.put(
          turn(
            [
              [0.055, 0],
              [0, 0.17],
            ],
            8,
          ),
          gold,
          pose(cos(a) * 0.265, 0.13, sin(a) * 0.265),
        )
        k.glow.put(
          ball(8, 6),
          [0xff4d5e, 0x46c7ff][i % 2],
          pose(cos(a) * 0.265, 0.31, sin(a) * 0.265, { s: 0.06 }),
        )
      }
      k.toy.put(ball(), 0xb0242f, pose(0, 0.1, 0, { sx: 0.46, sy: 0.24, sz: 0.46 }))
    } else if (n === 4) {
      k.toy.box(0xff6a1a, 0, 0.02, 0, 0.44, 0.04, 0.44)
      k.toy.put(
        turn(
          [
            [0.17, 0.03],
            [0.115, 0.22],
          ],
          20,
        ),
        0xff6a1a,
      )
      k.toy.put(
        turn(
          [
            [0.115, 0.22],
            [0.075, 0.36],
          ],
          20,
        ),
        0xfaf6ea,
      )
      k.toy.put(
        turn(
          [
            [0.075, 0.36],
            [0.03, 0.52],
            [0, 0.53],
          ],
          20,
        ),
        0xff6a1a,
      )
    } else if (n === 5) {
      k.toy.put(
        turn(
          [
            [0.24, 0],
            [0.22, 0.1],
            [0.12, 0.19],
            [0, 0.21],
          ],
          24,
        ),
        0x3f7fe0,
      )
      k.metal.put(drum(0.02, 0.02, 0.16, 8), steel, pose(0, 0.27, 0))
      this.prop = new T.Group()
      const p = new Kit(this.finishes)
      for (const a of [0, PI])
        p.toy.box(0xf2432c, cos(a) * 0.17, 0, sin(a) * 0.17, 0.32, 0.018, 0.09, { ry: -a, rx: 0.35 })
      p.toy.put(ball(), 0xffc52e, pose(0, 0.01, 0, { s: 0.08 }))
      p.build(this.prop)
      this.prop.position.y = 0.36
      this.hat.add(this.prop)
    } else if (n === 6) {
      k.toy.put(
        turn(
          [
            [0.16, 0],
            [0.2, 0.16],
            [0.22, 0.16],
            [0.22, 0.2],
            [0, 0.19],
          ],
          20,
        ),
        0xc8643a,
      )
      k.toy.put(
        turn(
          [
            [0.1, 0.18],
            [0.125, 0.32],
            [0.12, 0.5],
            [0.07, 0.6],
            [0, 0.62],
          ],
          16,
        ),
        0x3f9b52,
      )
      for (const d of [-1, 1]) {
        k.toy.bar(0x3f9b52, [d * 0.1, 0.36, 0], [d * 0.22, 0.38, 0], 0.045)
        k.toy.put(
          turn(
            [
              [0.045, 0],
              [0.05, 0.13],
              [0, 0.18],
            ],
            12,
          ),
          0x3f9b52,
          pose(d * 0.22, 0.37, 0),
        )
      }
      k.toy.put(ball(10, 6), 0xff6fa5, pose(0, 0.63, 0, { s: 0.09 }))
    } else if (n === 7) {
      k.toy.put(
        turn(
          [
            [0, 0.02],
            [0.3, 0.05],
            [0.31, 0.06],
            [0, 0.04],
          ],
          26,
        ),
        0xf4ead8,
      )
      k.toy.put(
        turn(
          [
            [0.09, 0.05],
            [0.18, 0.12],
            [0.21, 0.28],
            [0.195, 0.28],
            [0.165, 0.14],
            [0, 0.1],
          ],
          24,
        ),
        0xf4ead8,
      )
      k.toy.put(drum(0.185, 0.185, 0.015, 24, 0.004), 0x8a4d25, pose(0, 0.24, 0))
      k.toy.put(ring(0.07, 0.017, 18, 8), 0xf4ead8, pose(0.24, 0.18, 0, { rx: PI / 2 }))
    } else if (n === 8) {
      k.metal.put(
        turn(
          [
            [0.24, 0],
            [0.24, 0.07],
            [0.21, 0.18],
            [0.11, 0.27],
            [0, 0.29],
          ],
          22,
        ),
        0xb7bfca,
      )
      k.metal.put(ring(0.24, 0.022, 24, 8), gold, pose(0, 0.02, 0))
      for (const d of [-1, 1])
        for (let i = 0; i < 5; i++)
          k.toy.put(
            ball(10, 7),
            0xf6ecd4,
            pose(d * (0.25 + i * 0.045), 0.1 + i * i * 0.017, 0, { s: 0.115 - i * 0.017 }),
          )
    } else if (n === 9) {
      k.toy.put(
        skin(
          [-0.03, 0.03].map((x) =>
            [
              [-0.4, 0],
              [-0.1, 0.26],
              [0.18, 0.46],
              [0.3, 0.45],
              [0.27, 0.2],
              [0.42, 0],
            ].map(([z, y]) => [x * (1 - y), y, z]),
          ),
          {},
        ),
        0x6d8396,
      )
    }
    k.build(this.hat)
  }
  private wheel(i: number, track: number, axle: number, spec: ReturnType<typeof specOf>) {
    const { car } = this,
      side = i % 2 ? 1 : -1,
      z = i > 1 ? axle : -axle,
      r = this.radius,
      t = tyres[car.tyre],
      w = t.width,
      hub = new T.Group(),
      spin = new T.Group()
    hub.position.set(side * track, r, z)
    const k = new Kit(this.finishes)
    const rubber = 0x1c1e24,
      rim = r * (car.tyre === 0 ? 0.72 : car.tyre === 3 || car.tyre === 4 ? 0.62 : 0.69),
      h = w / 2
    // Tyre cross-section, turned around the axle
    const cross: [number, number][] = [
      [rim, -h * 0.86],
      [rim + 0.02, -h],
      [r - 0.045, -h * 1.04],
      [r - 0.012, -h * 0.86],
      [r, -h * 0.62],
      [r, h * 0.62],
      [r - 0.012, h * 0.86],
      [r - 0.045, h * 1.04],
      [rim + 0.02, h],
      [rim, h * 0.86],
    ]
    const lay = pose(0, 0, 0, { rz: -PI / 2 })
    k.matte.put(turn(cross, 32), rubber, lay)
    const line = [0x57c26a, 0x000000, 0xf2432c, 0x000000, 0x46a7e8, 0xffc52e][car.tyre]
    if (line)
      for (const d of [-1, 1])
        k.matte.put(ring((rim + r) / 2, 0.011, 32, 6), line, pose(d * h * 1.03, 0, 0, { rz: PI / 2 }))
    if (car.tyre === 3)
      for (let n = 0; n < 18; n++)
        for (const d of [-1, 0, 1]) {
          const a = ((n + (d ? 0.5 : 0)) / 18) * PI * 2
          k.matte.box(0x24262d, d * w * 0.33, cos(a) * r, sin(a) * r, w * 0.28, 0.045, 0.062, {
            rx: a,
            r: 0.008,
          })
        }
    else if (car.tyre === 4)
      for (let n = 0; n < 20; n++)
        for (const d of [-1, 1]) {
          const a = ((n + (d > 0 ? 0.5 : 0)) / 20) * PI * 2
          k.metal.put(
            turn(
              [
                [0.014, 0],
                [0.006, 0.034],
                [0, 0.035],
              ],
              6,
            ),
            0xe3e8ee,
            pose(d * w * 0.24, cos(a) * r, sin(a) * r, { rx: a }),
          )
        }
    else if (car.tyre !== 2)
      for (const d of [-0.32, 0, 0.32])
        k.matte.put(ring(r - 0.002, 0.006, 32, 4), 0x0c0d11, pose(d * w, 0, 0, { rz: PI / 2 }))
    this.rim(k, rim, h, side)
    k.build(spin)
    const still = new Kit(this.finishes),
      b = car.brake,
      size = rim * [0.55, 0.78, 0.88, 0.88][b],
      disc = new T.Mesh(turnGeometry(size, b), this.disc)
    if (b === 3) this.disc.color.setHex(0x4a4f59)
    disc.rotation.z = PI / 2
    disc.position.x = side * h * 0.1
    spin.add(disc)
    if (b)
      still.toy.box(
        [0, 0x6c7685, 0xffc52e, 0x19c3cf][b],
        side * h * 0.15,
        0,
        size * 0.86 * (i > 1 ? -1 : 1),
        0.09,
        0.2,
        0.1,
        { r: 0.03 },
      )
    // Coil spring and arm, coloured by the suspension choice
    const tone = [0x4aa3e8, 0xffc52e, 0xf2432c, 0xff8a1f, 0x57c26a][car.spring],
      long = 0.2 + springs[car.spring].travel * 0.7
    for (let n = 0; n < 5; n++)
      still.toy.put(
        ring(0.055, 0.014, 14, 6),
        tone,
        pose(-side * (h + 0.09), 0.06 + (n * long) / 5, 0, { rz: 0.1 }),
      )
    still.metal.bar(
      steel,
      [-side * h * 0.4, 0, 0],
      [-side * (track - 0.3), 0.02 + (car.spring > 2 ? 0.16 : 0.03), 0],
      0.035,
    )
    still.build(hub)
    hub.add(spin)
    this.root.add(hub)
    this.wheels.push({ hub, spin, side, axle: i > 1 ? 1 : 0 })
  }
  private rim(k: Kit, r: number, h: number, side: number) {
    const { car } = this,
      c = paints[car.metal],
      x = side * h * 0.62,
      lay = pose(0, 0, 0, { rz: -PI / 2 })
    k.metal.put(
      turn(
        [
          [r * 1.0, -h * 0.9],
          [r * 1.02, -h * 0.98],
          [r * 0.93, -h * 0.9],
          [r * 0.9, h * 0.0],
          [r * 0.93, h * 0.9],
          [r * 1.02, h * 0.98],
          [r, h * 0.9],
        ],
        28,
      ),
      c,
      lay,
    )
    const bag = car.finish === 2 ? k.toy : k.metal
    const spoke = (a: number, w: number, d = 0.03, from = 0.1, to = 0.95, lean = 0) =>
      bag.box(c, x, cos(a) * r * ((from + to) / 2), sin(a) * r * ((from + to) / 2), d, r * (to - from), w, {
        rx: a + lean,
        r: 0.01,
      })
    const n = car.rim
    if (n === 0) for (let i = 0; i < 5; i++) spoke((i / 5) * PI * 2, 0.075, 0.04)
    else if (n === 1)
      for (let i = 0; i < 12; i++)
        for (const d of [-0.35, 0.35]) spoke((i / 12) * PI * 2, 0.02, 0.025, 0.12, 0.98, d)
    else if (n === 2) {
      bag.put(
        turn(
          [
            [r * 0.95, 0],
            [r * 0.9, 0.03],
            [r * 0.25, 0.05],
            [0, 0.05],
          ],
          28,
        ),
        c,
        pose(x - side * 0.02, 0, 0, { rz: -side * (PI / 2) }),
      )
      for (let i = 0; i < 12; i++)
        k.matte.box(
          0x20242d,
          x + side * 0.012,
          cos((i / 12) * PI * 2) * r * 0.66,
          sin((i / 12) * PI * 2) * r * 0.66,
          0.05,
          r * 0.34,
          0.018,
          { rx: (i / 12) * PI * 2 + 0.4 },
        )
    } else if (n === 3) {
      bag.put(
        turn(
          [
            [r * 0.95, 0],
            [r * 0.72, -0.02],
            [r * 0.5, 0.04],
            [0, 0.045],
          ],
          28,
        ),
        c,
        pose(x - side * 0.02, 0, 0, { rz: -side * (PI / 2) }),
      )
      for (let i = 0; i < 10; i++)
        k.matte.put(
          drum(0.022, 0.022, 0.03, 10, 0),
          0x14161c,
          pose(x - side * 0.01, cos((i / 10) * PI * 2) * r * 0.76, sin((i / 10) * PI * 2) * r * 0.76, {
            rz: PI / 2,
          }),
        )
    } else if (n === 4)
      for (let i = 0; i < 6; i++)
        for (const d of [-0.14, 0.14]) spoke((i / 6) * PI * 2 + d, 0.034, 0.035, 0.18, 0.96)
    else
      for (let i = 0; i < 6; i++)
        bag.put(
          ball(12, 8),
          c,
          pose(x, cos((i / 6) * PI * 2) * r * 0.55, sin((i / 6) * PI * 2) * r * 0.55, {
            sx: 0.05,
            sy: r * 0.6,
            sz: r * 0.46,
            rx: (i / 6) * PI * 2,
          }),
        )
    k.metal.put(
      drum(0.055, 0.045, 0.05, 14),
      n === 5 ? gold : chrome,
      pose(x + side * 0.025, 0, 0, { rz: -side * (PI / 2) }),
    )
  }
  // `glow` heats the discs, `brake` lights the tail.
  lights(brake: boolean, glow: number) {
    this.stop.color.setRGB(brake ? 5 : 0.85, brake ? 0.35 : 0.06, brake ? 0.22 : 0.05)
    this.disc.emissiveIntensity = glow * 2.4
  }
  dispose() {
    this.root.removeFromParent()
    this.root.traverse((n) => n instanceof T.Mesh && n.geometry.dispose())
    this.map.dispose()
    this.paint.dispose()
    this.stop.dispose()
    this.disc.dispose()
  }
}
const axleGap = (c: Car) => bodies[c.body].base
function turnGeometry(r: number, kind: number) {
  const b = new Bag()
  b.put(kind ? drum(r, r, 0.03, 28, 0.006) : drum(r, r * 0.92, 0.12, 24, 0.03), 0xffffff)
  if (kind) b.put(drum(r * 0.42, r * 0.42, 0.07, 18, 0.01), 0xffffff)
  const g = b.build()
  g.deleteAttribute('color')
  return g
}
function bed(k: Kit, b: Paint) {
  // Open load bed with a roll bar and light pods
  k.matte.box(0x1a1d25, 0, 1.075, 1.44, 1.5, 0.03, 1.5)
  for (const d of [-1, 1]) {
    b.flat(slab(0.13, 0.16, 1.66, 0.04), pose(d * 0.82, 1.13, 1.45))
    k.metal.bar(chrome, [d * 0.7, 1.05, 0.82], [d * 0.62, 1.68, 0.78], 0.045, 12)
    k.metal.bar(chrome, [d * 0.66, 1.4, 0.8], [d * 0.72, 1.08, 1.4], 0.035, 10)
  }
  b.flat(slab(1.7, 0.16, 0.12, 0.04), pose(0, 1.13, 2.24))
  k.metal.bar(chrome, [-0.62, 1.68, 0.78], [0.62, 1.68, 0.78], 0.045, 12)
  for (const x of [-0.36, -0.12, 0.12, 0.36]) {
    k.matte.put(drum(0.1, 0.085, 0.11, 14), black, pose(x, 1.78, 0.74, { rx: PI / 2 }))
    k.glow.put(drum(0.08, 0.08, 0.02, 14, 0.005), 0xffe9ad, pose(x, 1.78, 0.68, { rx: PI / 2 }))
  }
}
function buggy(k: Kit, b: Paint, s: Shape, half: number, axle: number) {
  // Tub without wheel arches
  const zs = Array.from(
    { length: 25 },
    (_, i) => s.deck[0][0] + ((s.deck.at(-1)![0] - s.deck[0][0]) * i) / 24,
  )
  const rings = zs.map((z) => {
    const y = curve(s.deck, z),
      w = curve(s.wide, z),
      out: number[][] = []
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * PI * 2,
        c = cos(a),
        n = sin(a),
        q = (v: number, e: number) => Math.sign(v) * abs(v) ** e
      out.push([q(c, 0.55) * w, (y + s.sill) / 2 + q(n, 0.55) * ((y - s.sill) / 2), z])
    }
    return out
  })
  b.wrap(skin(rings), true)
  const tube = 0x2b2f3a,
    bar = (p: number[], q: number[], r = 0.036) => k.toy.bar(tube, p, q, r, 10)
  for (const d of [-1, 1]) {
    const a = [d * 0.62, 0.74, -0.62],
      c = [d * 0.52, 1.52, -0.12],
      e = [d * 0.52, 1.56, 0.66],
      f = [d * 0.44, 0.78, 1.5]
    bar(a, c)
    bar(c, e)
    bar(e, f)
    bar([d * 0.68, 0.7, 0.72], e)
    bar([d * 0.68, 0.7, 0.72], [d * 0.6, 1.2, 0.72], 0.03)
    bar([d * 0.3, 0.52, -1.7], [d * 0.6, 0.46, -axle], 0.03)
    bar([d * 0.4, 0.5, 1.2], [d * 0.7, 0.42, axle], 0.034)
    // Mudguards
    b.flat(
      turn(
        [
          [0.42, -0.13],
          [0.45, -0.12],
          [0.45, 0.12],
          [0.42, 0.13],
        ],
        16,
        PI * 0.7,
      ),
      pose(d * 0.92, 0.36, -axle, { rz: PI / 2, rx: 0.1 + PI * 0.15 }),
      'second',
    )
    k.metal.put(drum(0.16, 0.12, 0.14, 18), chrome, pose(d * 0.34, 0.66, -1.72, { rx: PI / 2 }))
    k.glow.put(drum(0.13, 0.13, 0.02, 18, 0.006), 0xfff0c8, pose(d * 0.34, 0.66, -1.8, { rx: PI / 2 }))
    k.glow.put(drum(0.085, 0.085, 0.02, 16, 0.006), 0xffe9ad, pose(d * 0.26, 1.66, -0.16, { rx: PI / 2 }))
    k.matte.put(drum(0.11, 0.08, 0.12, 16), black, pose(d * 0.26, 1.66, -0.09, { rx: PI / 2 }))
  }
  bar([-0.52, 1.52, -0.12], [0.52, 1.52, -0.12])
  bar([-0.52, 1.56, 0.66], [0.52, 1.56, 0.66])
  bar([-0.52, 1.54, 0.27], [0.52, 1.54, 0.27], 0.028)
  // Seat, driver and wheel
  k.matte.box(0x20232c, 0, 0.9, 0.52, 0.62, 0.66, 0.16, { rx: 0.18, r: 0.06 })
  k.toy.put(ball(), 0xf2f0ea, pose(0, 1.26, 0.3, { sx: 0.32, sy: 0.33, sz: 0.35 }))
  k.glass.put(ball(), 0x18222f, pose(0, 1.27, 0.23, { sx: 0.27, sy: 0.15, sz: 0.27 }))
  k.toy.box(0x2f6fdc, 0, 0.92, 0.3, 0.46, 0.4, 0.28, { r: 0.1 })
  k.matte.put(ring(0.15, 0.02, 20, 8), black, pose(0, 0.98, -0.14, { rx: 1.1 }))
  k.matte.box(black, 0, 0.36, 0.3, 1.2, 0.1, 1.7)
}
