// Geometry of every part and tool. Origins match the slots in data.ts, z points to the nose of the car.
import * as T from 'three'
import { clay, type Clay, type Finish } from './clay'
import { cylinders, type Kind, type V3 } from './data'
import { props } from './props'

const steel = 0xb4bac1,
  iron = 0x59626b,
  alu = 0xc2c8cd,
  rubber = 0x1b1c1f
const metal: Finish = { metal: 0.85, rough: 0.35 },
  cast: Finish = { metal: 0.55, rough: 0.55 },
  soft: Finish = { rough: 0.9 }

// Loop of a belt around pulleys: the hull of circles in the xy plane.
function loop(circles: [number, number, number][], thick: number, width: number) {
  const ring = (grow: number) =>
    Array.from({ length: 96 }, (_, i) => {
      const a = (i / 96) * Math.PI * 2,
        dx = Math.cos(a),
        dy = Math.sin(a)
      let best = -9,
        p: [number, number] = [0, 0]
      for (const [x, y, r] of circles) {
        const q = x * dx + y * dy + r + grow
        if (q > best) {
          best = q
          p = [x + dx * (r + grow), y + dy * (r + grow)]
        }
      }
      return new T.Vector2(...p)
    })
  const shape = new T.Shape(ring(thick))
  shape.holes.push(new T.Path(ring(0)))
  const g = new T.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 1 })
  g.translate(0, 0, -width / 2)
  return g
}
function tyre(c: Clay, flat: boolean) {
  const r = 0.33,
    w = 0.105
  const g = new T.LatheGeometry(
    [
      [0.2, -w * 0.8],
      [0.225, -w * 0.98],
      [0.27, -w * 1.06],
      [0.308, -w],
      [0.326, -w * 0.78],
      [r, -w * 0.4],
      [r, w * 0.4],
      [0.326, w * 0.78],
      [0.308, w],
      [0.27, w * 1.06],
      [0.225, w * 0.98],
      [0.2, w * 0.8],
    ].map(([a, b]) => new T.Vector2(a, b)),
    48,
  )
  g.rotateZ(-Math.PI / 2)
  if (flat) {
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i)
      if (y > -0.2) continue
      p.setY(i, -0.2 + (y + 0.2) * 0.42)
      p.setX(i, p.getX(i) * (1 + (-0.2 - y) * 2.6))
    }
    g.computeVertexNormals()
  }
  c.own(g, rubber, 0, 0, 0, soft)
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2
    if (flat && Math.sin(a) < -0.55) continue
    c.box(0x131417, 0, Math.sin(a) * 0.3305, Math.cos(a) * 0.3305, 0.15, 0.008, 0.012, {
      rough: 0.95,
      rot: [-a + Math.PI / 2, 0, 0],
      bevel: 0.001,
    })
  }
  c.at([0, 0, 0], [0, 0, -Math.PI / 2], () => {
    c.lathe(
      alu,
      0,
      0,
      0,
      [
        [0.2, -0.085],
        [0.212, -0.09],
        [0.205, -0.07],
        [0.188, -0.05],
        [0.188, 0.05],
        [0.205, 0.07],
        [0.214, 0.092],
        [0.202, 0.096],
        [0.19, 0.07],
      ],
      { metal: 0.8, rough: 0.28, sides: 40 },
    )
    c.tube(alu, 0, 0.05, 0, 0.24, 0.02, metal)
    c.tube(0x3a3f46, 0, 0.074, 0, 0.055, 0.03, { metal: 0.6, rough: 0.4 })
  })
  for (let i = 0; i < 5; i++)
    c.at([0.06, 0, 0], [(i / 5) * Math.PI * 2, 0, 0], () => {
      c.box(alu, 0, 0.115, 0.018, 0.028, 0.16, 0.026, metal)
      c.box(alu, 0, 0.115, -0.018, 0.028, 0.16, 0.026, metal)
    })
}
const build: Record<Kind, (c: Clay) => void> = {
  ...props,
  wheel: (c) => tyre(c, false),
  disc: (c) => {
    c.at([0, 0, 0], [0, 0, -Math.PI / 2], () => {
      c.lathe(
        0xa9afb5,
        0,
        0,
        0,
        [
          [0.07, -0.004],
          [0.165, -0.004],
          [0.165, -0.016],
          [0.07, -0.016],
          [0.07, -0.004],
        ],
        { metal: 0.95, rough: 0.22, sides: 40 },
      )
      c.lathe(
        0xa9afb5,
        0,
        0,
        0,
        [
          [0.07, 0.016],
          [0.165, 0.016],
          [0.165, 0.004],
          [0.07, 0.004],
        ],
        { metal: 0.95, rough: 0.22, sides: 40 },
      )
      c.tube(iron, 0, 0.012, 0, 0.15, 0.05, cast)
      c.tube(iron, 0, 0.05, 0, 0.055, 0.04, cast)
    })
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4
      c.barX(steel, 0.075, Math.sin(a) * 0.055, Math.cos(a) * 0.055, 0.013, 0.07, metal)
    }
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2
      c.box(0x50565d, 0, Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0.012, 0.075, 0.006, {
        ...cast,
        rot: [-a + Math.PI / 2, 0, 0],
      })
    }
  },
  caliper: (c) => {
    c.box(0xd6392c, 0.03, 0, -0.02, 0.045, 0.17, 0.09, { rough: 0.4, bevel: 0.014 })
    c.box(0xd6392c, -0.045, 0, -0.02, 0.035, 0.15, 0.08, { rough: 0.4, bevel: 0.012 })
    c.box(0xb52f24, 0, 0, -0.055, 0.09, 0.13, 0.03, { rough: 0.45, bevel: 0.01 })
    c.barX(0xf2e6d2, 0.056, 0, -0.02, 0.055, 0.006, { rough: 0.5 })
    c.pipe(
      rubber,
      [
        [-0.05, 0.05, -0.04],
        [-0.1, 0.12, -0.05],
        [-0.12, 0.2, 0],
      ],
      0.007,
      soft,
    )
  },
  pads: (c) => {
    for (const s of [-1, 1]) {
      c.box(0x8d9299, s * 0.026, 0, 0, 0.007, 0.12, 0.06, metal)
      c.box(0x6d5b4b, s * 0.0185, 0, 0, 0.01, 0.105, 0.052, { rough: 0.95 })
    }
    c.box(0x9ea4aa, 0, 0.062, 0, 0.055, 0.004, 0.016, metal)
  },
  battery: (c) => {
    c.box(0x24282e, 0, -0.015, 0, 0.24, 0.16, 0.17, { rough: 0.55, bevel: 0.012 })
    c.box(0x2f7fd6, 0, -0.02, 0.0855, 0.2, 0.09, 0.002, { rough: 0.4 })
    c.box(0xffffff, -0.03, -0.02, 0.0868, 0.09, 0.03, 0.001)
    c.box(0xf6c945, 0.06, -0.02, 0.0868, 0.04, 0.05, 0.001)
    c.box(0x3a4048, 0, 0.076, 0, 0.245, 0.026, 0.175, { rough: 0.5, bevel: 0.01 })
    for (let i = 0; i < 6; i++) c.tube(0x15181c, -0.09 + i * 0.036, 0.091, 0.005, 0.022, 0.006)
    c.tube(0xc3c8cd, -0.085, 0.105, -0.04, 0.026, 0.04, metal)
    c.tube(0xc3c8cd, 0.085, 0.105, -0.04, 0.026, 0.04, metal)
    // Plus and minus marks next to the posts.
    c.box(0xff4436, -0.085, 0.0905, -0.005, 0.034, 0.004, 0.009, { glow: 0.25 })
    c.box(0xff4436, -0.085, 0.0905, -0.005, 0.009, 0.004, 0.034, { glow: 0.25 })
    c.box(0xf4f6f8, 0.085, 0.0905, -0.005, 0.034, 0.004, 0.009, { glow: 0.2 })
    c.box(steel, 0, 0.097, 0.05, 0.26, 0.012, 0.024, metal)
  },
  radiator: (c) => {
    c.box(0x3b4046, 0, 0, 0, 0.72, 0.4, 0.028, { metal: 0.6, rough: 0.6 })
    for (let i = 0; i < 40; i++)
      for (const s of [-1, 1])
        c.box(0x7d858d, -0.35 + i * 0.018, 0, s * 0.018, 0.005, 0.4, 0.008, {
          metal: 0.8,
          rough: 0.4,
          bevel: 0,
        })
    for (const s of [-1, 1]) {
      c.box(0x23272c, s * 0.385, 0, 0, 0.06, 0.42, 0.06, { rough: 0.45, bevel: 0.012 })
      c.box(steel, s * 0.37, 0.225, 0, 0.05, 0.012, 0.05, metal)
    }
    c.box(alu, 0, 0.21, 0, 0.8, 0.024, 0.05, metal)
    c.box(alu, 0, -0.21, 0, 0.8, 0.024, 0.05, metal)
    c.tube(0x1c1f23, -0.28, 0.245, 0, 0.06, 0.035, { rough: 0.4 })
    c.tube(0xf0b429, -0.28, 0.264, 0, 0.036, 0.004)
    c.barZ(steel, 0.3, 0.185, -0.045, 0.036, 0.05, metal)
    c.barZ(steel, -0.32, -0.13, -0.045, 0.036, 0.05, metal)
  },
  muffler: (c) => {
    c.at([0, 0, 0], [Math.PI / 2, 0, 0], () =>
      c.lathe(
        0x9aa1a8,
        0,
        0,
        0,
        [
          [0.03, -0.25],
          [0.085, -0.235],
          [0.1, -0.2],
          [0.1, 0.2],
          [0.085, 0.235],
          [0.03, 0.25],
        ],
        { metal: 0.85, rough: 0.35 },
      ),
    )
    for (const z of [-0.16, 0, 0.16]) c.ring(0x82898f, 0, 0, z, 0.1, 0.005, metal)
    c.barZ(0x9aa1a8, 0, 0, 0.27, 0.052, 0.08, metal)
    c.barZ(0x7b828a, 0, 0, 0.3, 0.12, 0.014, metal)
    c.box(0x7b828a, 0, -0.01, 0.3, 0.2, 0.05, 0.014, metal)
    c.pipe(
      0xc6ccd2,
      [
        [0, 0, -0.24],
        [0.02, 0, -0.32],
        [0.04, 0.01, -0.44],
      ],
      0.032,
      metal,
    )
  },
  block: (c) => blockShape(c, 0x4d6277),
  crank: (c) => {
    c.barZ(steel, 0, 0, 0, 0.05, 0.6, metal)
    cylinders.forEach((z, i) => {
      const s = i === 0 || i === 3 ? 1 : -1
      for (const d of [-0.028, 0.028])
        c.box(0x9299a1, 0, s * 0.018, z + d, 0.075, 0.12, 0.014, { ...metal, bevel: 0.006 })
      c.barZ(0xd3d8dc, 0, s * 0.055, z, 0.04, 0.05, metal)
    })
    c.barZ(0x3b4148, 0, 0, 0.315, 0.1, 0.024, cast)
    c.barZ(0x2c3137, 0, 0, 0.372, 0.13, 0.034, cast)
    c.barZ(0x868d94, 0, 0, 0.392, 0.04, 0.02, metal)
    c.barZ(0x6b727a, 0, 0, -0.29, 0.2, 0.02, cast)
  },
  piston: (c) => {
    c.tube(0xd4d9dd, 0, 0.008, 0, 0.096, 0.062, { metal: 0.8, rough: 0.25 })
    for (const y of [0.026, 0.016, 0.006]) c.tube(0x4a5058, 0, y, 0, 0.0975, 0.003, metal)
    c.box(0x9aa1a8, 0, -0.07, 0, 0.026, 0.11, 0.018, metal)
    c.barZ(0x9aa1a8, 0, -0.125, 0, 0.05, 0.024, metal)
  },
  gasket: (c) => {
    const s = new T.Shape()
    s.moveTo(-0.15, -0.27).lineTo(0.15, -0.27).lineTo(0.15, 0.27).lineTo(-0.15, 0.27).closePath()
    for (const z of cylinders) s.holes.push(new T.Path().absarc(0, z, 0.05, 0, Math.PI * 2))
    const g = new T.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false, curveSegments: 20 })
    g.rotateX(-Math.PI / 2)
    c.own(g, 0xc98a3c, 0, -0.003, 0, { metal: 0.45, rough: 0.5 })
    for (const z of cylinders)
      c.ring(0xd9dde0, 0, 0.002, z, 0.052, 0.003, { ...metal, rot: [Math.PI / 2, 0, 0] })
  },
  head: headShape,
  tbelt: (c) => {
    c.own(
      loop(
        [
          [0, -0.17, 0.05],
          [0, 0.16, 0.076],
        ],
        0.009,
        0.026,
      ),
      0x23252a,
      0,
      0,
      0,
      soft,
    )
    c.own(
      loop(
        [
          [0, -0.17, 0.0592],
          [0, 0.16, 0.0852],
        ],
        0.001,
        0.006,
      ),
      0xf2c33a,
      0,
      0,
      0,
      soft,
    )
  },
  cover: (c) => coverShape(c, 0xd23a2c),
  plug: (c) => {
    c.tube(0xb9bfc5, 0, -0.035, 0, 0.016, 0.035, metal)
    c.tube(0xd9dde1, 0, -0.012, 0, 0.026, 0.014, { ...metal, sides: 6 })
    c.tube(0xf4f1ea, 0, 0.018, 0, 0.017, 0.046, { rough: 0.25 })
    for (const y of [0.012, 0.022]) c.tube(0xd8d4c8, 0, y, 0, 0.0185, 0.003, { rough: 0.25 })
    c.tube(0xc3c8cd, 0, 0.046, 0, 0.009, 0.014, metal)
    c.box(0x9aa1a8, 0.004, -0.057, 0, 0.012, 0.003, 0.004, metal)
  },
  belt: (c) => {
    c.own(
      loop(
        [
          [-0.04, -0.11, 0.066],
          [0.21, 0.08, 0.044],
          [-0.17, 0.08, 0.05],
        ],
        0.008,
        0.022,
      ),
      0x202226,
      0,
      0,
      0,
      soft,
    )
  },
  filter: (c) => {
    c.tube(0xf07a23, 0, 0, 0, 0.09, 0.1, { rough: 0.35, bevel: 0.01 })
    c.tube(0xf7f3ea, 0, 0.005, 0, 0.0912, 0.035)
    c.tube(0x2b2f36, 0, 0.052, 0, 0.08, 0.012, soft)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2
      c.box(0xc85f14, Math.cos(a) * 0.044, -0.034, Math.sin(a) * 0.044, 0.006, 0.026, 0.01, {
        rot: [0, -a, 0],
      })
    }
  },
  // Tools: the working tip sits at the origin and works along -y.
  ratchet: (c) => {
    c.tube(0xd0d5da, 0, 0.022, 0, 0.034, 0.044, { ...metal, sides: 12 })
    c.tube(0xb7bdc4, 0, 0.055, 0, 0.056, 0.026, metal)
    c.tube(0x2b2f36, 0, 0.07, 0, 0.034, 0.006)
    c.box(0xc7ccd2, 0, 0.055, 0.075, 0.02, 0.016, 0.11, metal)
    c.barZ(0xd8412f, 0, 0.055, 0.2, 0.036, 0.15, { rough: 0.5, bevel: 0.008 })
    c.barZ(0x25282d, 0, 0.055, 0.13, 0.038, 0.012)
    c.barZ(0x25282d, 0, 0.055, 0.274, 0.038, 0.012)
  },
  gun: (c) => {
    c.tube(0x3a3f46, 0, 0.025, 0, 0.036, 0.05, { ...metal, sides: 12 })
    c.tube(0x8b929a, 0, 0.07, 0, 0.07, 0.05, metal)
    c.tube(0xf0a51e, 0, 0.15, 0, 0.1, 0.12, { rough: 0.45, bevel: 0.016 })
    c.tube(0x25282d, 0, 0.225, 0, 0.09, 0.04, { rough: 0.6, bevel: 0.012 })
    c.box(0x25282d, 0, 0.165, 0.1, 0.045, 0.06, 0.14, { rough: 0.7, bevel: 0.014 })
    c.box(0x25282d, 0, 0.165, 0.18, 0.05, 0.07, 0.03, { rough: 0.7, bevel: 0.01 })
    c.box(0xd8412f, 0, 0.125, 0.075, 0.018, 0.02, 0.035)
    c.barZ(steel, 0, 0.165, 0.205, 0.022, 0.03, metal)
  },
  hammer: (c) => {
    c.tube(0xb98146, 0, 0.1, 0, 0.03, 0.3, { rough: 0.6 })
    c.tube(0x25282d, 0, 0, 0, 0.034, 0.12, soft)
    c.box(0x8b929a, 0, 0.26, 0, 0.036, 0.042, 0.06, metal)
    c.barZ(0x9aa1a8, 0, 0.26, -0.055, 0.048, 0.05, metal)
    c.barZ(0xb7bdc4, 0, 0.26, 0.05, 0.03, 0.05, metal)
  },
  oil: (c) => jug(c, 0x1f2329, 0xf0a51e),
  cool: (c) => jug(c, 0x3cc36a, 0xf4f6f8),
  tray: (c) => {
    c.at([0, -0.01, 0], [0, 0, 0], () =>
      c.lathe(
        0x30353c,
        0,
        0,
        0,
        [
          [0, -0.035],
          [0.27, -0.035],
          [0.31, 0.045],
          [0.32, 0.045],
          [0.32, 0.035],
          [0.285, -0.045],
          [0, -0.045],
        ],
        { rough: 0.5, sides: 36 },
      ),
    )
    c.box(0x30353c, 0.34, 0.03, 0, 0.06, 0.014, 0.1)
  },
}
function jug(c: Clay, body: number, tag: number) {
  c.box(body, 0, -0.02, 0, 0.11, 0.2, 0.17, { rough: 0.4, bevel: 0.025 })
  c.box(tag, 0.0565, -0.03, 0, 0.002, 0.11, 0.12, { rough: 0.5 })
  c.box(tag, -0.0565, -0.03, 0, 0.002, 0.11, 0.12, { rough: 0.5 })
  c.box(body, 0.058, -0.03, 0, 0.002, 0.03, 0.09, { rough: 0.5 })
  c.box(body, -0.058, -0.03, 0, 0.002, 0.03, 0.09, { rough: 0.5 })
  c.tube(body, 0, 0.1, -0.05, 0.05, 0.05, { rough: 0.4 })
  c.tube(0xe8453a, 0, 0.13, -0.05, 0.042, 0.022, { rough: 0.4 })
  c.pipe(
    body,
    [
      [0, 0.075, 0.06],
      [0, 0.125, 0.045],
      [0, 0.128, 0],
      [0, 0.08, -0.02],
    ],
    0.014,
    { rough: 0.4 },
  )
}
function headShape(c: Clay) {
  c.box(alu, 0, 0, 0, 0.3, 0.11, 0.54, { metal: 0.7, rough: 0.42, bevel: 0.01 })
  for (const z of cylinders) {
    c.barX(0x3a3f46, 0.151, -0.01, z, 0.05, 0.01, soft)
    c.barX(0x6b727a, -0.15, -0.02, z, 0.058, 0.03, cast)
    c.box(0x9aa1a8, -0.155, 0.045, z, 0.05, 0.05, 0.05, { ...cast, rot: [0, 0, 0.53] })
  }
  for (const x of [0.14, -0.14])
    for (const z of [0.13, -0.13]) c.tube(0x9aa1a8, x, 0.056, z, 0.045, 0.02, cast)
  for (const z of cylinders) for (const x of [-0.04, 0.045]) c.tube(0x7b828a, x, 0.062, z, 0.034, 0.03, metal)
  c.barZ(0xd3d8dc, 0, 0.068, 0, 0.034, 0.5, metal)
}
function coverShape(c: Clay, color: number) {
  c.box(color, 0, 0, 0, 0.23, 0.062, 0.52, { rough: 0.38, metal: 0.25, bevel: 0.022 })
  c.box(color, 0, -0.026, 0, 0.27, 0.012, 0.55, { rough: 0.45, metal: 0.25 })
  for (let i = -2; i <= 2; i++) c.box(0xe9ecef, i * 0.032, 0.033, -0.02, 0.008, 0.006, 0.28, metal)
  c.tube(0x22262b, 0.09, 0.05, -0.12, 0.056, 0.04, { rough: 0.45 })
  c.tube(0xf6c945, 0.09, 0.071, -0.12, 0.034, 0.003)
  // Lifting eye
  c.box(steel, 0, 0.045, 0, 0.05, 0.03, 0.03, metal)
  c.ring(steel, 0, 0.09, 0, 0.03, 0.009, { ...metal, rot: [0, Math.PI / 2, 0] })
}
function blockShape(c: Clay, color: number) {
  // Walls around four real bores.
  const plate = new T.Shape()
  plate.moveTo(-0.17, -0.28).lineTo(0.17, -0.28).lineTo(0.17, 0.28).lineTo(-0.17, 0.28).closePath()
  for (const z of cylinders) plate.holes.push(new T.Path().absarc(0, z, 0.05, 0, Math.PI * 2))
  const top = new T.ExtrudeGeometry(plate, { depth: 0.16, bevelEnabled: false, curveSegments: 24 })
  top.rotateX(-Math.PI / 2)
  c.own(top, 0xa5acb3, 0, 0.012, 0, { metal: 0.8, rough: 0.35 })
  const skin: Finish = { metal: 0.35, rough: 0.5, bevel: 0.012 }
  for (const s of [-1, 1]) {
    c.box(color, s * 0.178, 0.07, 0, 0.026, 0.19, 0.56, skin)
    for (const z of cylinders) c.barX(color, s * 0.185, 0.06, z, 0.115, 0.02, skin)
    c.box(color, s * 0.17, -0.09, 0, 0.05, 0.16, 0.56, skin)
  }
  c.box(color, 0, 0.07, -0.272, 0.36, 0.19, 0.02, skin)
  c.box(color, 0, 0.07, 0.272, 0.36, 0.19, 0.02, skin)
  c.box(color, 0, -0.1, -0.272, 0.36, 0.17, 0.02, skin)
  // Front opening for the crankshaft.
  c.box(color, 0.11, -0.09, 0.272, 0.13, 0.16, 0.02, skin)
  c.box(color, -0.11, -0.09, 0.272, 0.13, 0.16, 0.02, skin)
  c.box(0x15181c, 0, 0, 0, 0.3, 0.02, 0.52)
  // Sump
  c.box(0x2b2f36, 0, -0.18, 0, 0.36, 0.02, 0.56, { metal: 0.5, rough: 0.5 })
  c.box(0x2b2f36, 0, -0.225, -0.08, 0.3, 0.08, 0.36, { metal: 0.5, rough: 0.45, bevel: 0.02 })
  c.tube(0x59626b, 0.17, -0.145, 0.12, 0.08, 0.03, cast)
  // Alternator and water pump
  c.barZ(0xa5acb3, 0.25, 0.1, 0.24, 0.12, 0.14, metal)
  for (let i = 0; i < 6; i++) c.barZ(0x59626b, 0.25, 0.1, 0.19 + i * 0.02, 0.124, 0.006, cast)
  c.barZ(0x2c3137, 0.25, 0.1, 0.372, 0.088, 0.034, cast)
  c.barZ(steel, 0.25, 0.1, 0.33, 0.02, 0.09, metal)
  c.barZ(0x7b828a, -0.13, 0.1, 0.3, 0.09, 0.05, cast)
  c.barZ(0x2c3137, -0.13, 0.1, 0.372, 0.1, 0.034, cast)
  c.barZ(steel, -0.17, 0.0, 0.31, 0.044, 0.06, metal)
  // Engine mounts
  for (const x of [0.3, -0.3])
    for (const z of [0.2, -0.2])
      c.box(0x30353c, x * 0.86, -0.012, z, 0.14, 0.022, 0.07, { metal: 0.5, rough: 0.5 })
  // Intake with the fuel rail and the loom plug, on the right side
  for (const z of cylinders)
    c.pipe(
      alu,
      [
        [0.17, 0.2, z],
        [0.22, 0.2, z],
        [0.25, 0.13, z],
      ],
      0.022,
      metal,
    )
  c.barZ(0xd8a13a, 0.2, 0.245, 0, 0.022, 0.46, metal)
  c.tube(0xd8a13a, 0.2, 0.27, 0.05, 0.022, 0.05, metal)
  c.box(0x2a5fae, 0.2, 0.235, -0.2, 0.05, 0.045, 0.06, { rough: 0.5 })
  c.tube(steel, 0.13, 0.225, 0.27, 0.044, 0.07, metal)
}
function lump(c: Clay, body: number, cover: number) {
  blockShape(c, body)
  c.at([0, 0.24, 0], [0, 0, 0], () => headShape(c))
  c.at([0, 0.335, 0], [0, 0, 0], () => coverShape(c, cover))
  c.at([0, -0.09, 0], [0, 0, 0], () => build.crank(c))
  c.at([0, 0.08, 0.315], [0, 0, 0], () => build.tbelt(c))
  c.at([0, 0.24, 0.315], [0, 0, 0], () => camwheel(c))
  for (const x of [0.14, -0.14]) for (const z of [0.13, -0.13]) c.bolt([x, 0.312, z], [0, 1, 0])
  for (const z of [0.2, -0.2]) c.bolt([0, 0.368, z], [0, 1, 0], 0.02)
}
const cache = new Map<string, T.BufferGeometry>()
export function shape(
  name:
    | Kind
    | 'flat'
    | 'dead'
    | 'whole'
    | 'camwheel'
    | 'bolt'
    | 'plughead'
    | 'clamp'
    | 'hook'
    | 'boot'
    | 'hoseend',
) {
  let g = cache.get(name)
  if (!g) {
    const more: Record<string, (c: Clay) => void> = {
      flat: (c) => tyre(c, true),
      // The engine that came with the car is one closed lump.
      dead: (c) => lump(c, 0x6d5a4a, 0x6f3d33),
      whole: (c) => lump(c, 0x56626e, 0x2f6fb5),
      camwheel,
      bolt: (c) => c.bolt([0, 0, 0], [0, 1, 0]),
      clamp: (c) => {
        c.ring(0xc3c8cd, 0, -0.01, 0, 0.018, 0.007, { ...metal, rot: [Math.PI / 2, 0, 0] })
        c.box(0xffffff, 0, -0.004, 0.032, 0.026, 0.026, 0.04, { rough: 0.5 })
      },
      boot: (c) => {
        c.tube(0xffffff, 0, 0.005, 0, 0.026, 0.05, { rough: 0.6, top: 0.36 })
        c.tube(0xffffff, 0, -0.022, 0, 0.03, 0.012, { rough: 0.6 })
      },
      plughead: (c) => {
        c.box(0xffffff, 0, 0.006, 0, 0.044, 0.04, 0.056, { rough: 0.5, bevel: 0.008 })
        c.box(0x20242a, 0, -0.018, 0, 0.036, 0.016, 0.046)
        c.box(0xe9ecef, 0.023, 0.006, 0, 0.004, 0.02, 0.02)
      },
      hoseend: (c) => {
        c.tube(0x30343b, 0, 0.0, 0, 0.056, 0.07, soft)
        c.tube(steel, 0, -0.012, 0, 0.061, 0.014, metal)
        c.box(steel, 0.034, -0.012, 0, 0.014, 0.014, 0.018, metal)
      },
      hook: (c) => {
        c.tube(0xf5b81f, 0, 0.12, 0, 0.07, 0.08, { rough: 0.4, bevel: 0.012 })
        c.tube(0x30353c, 0, 0.07, 0, 0.03, 0.04, metal)
        c.own(new T.TorusGeometry(0.035, 0.012, 10, 24, Math.PI * 1.45), 0xd9dde1, 0, 0.022, 0, {
          ...metal,
          rot: [0, 0, Math.PI * 0.62],
        })
      },
    }
    g = clay(more[name] ?? build[name as Kind])
    cache.set(name, g)
  }
  return g
}
function camwheel(c: Clay) {
  c.barZ(0x9aa1a8, 0, 0, 0, 0.152, 0.024, metal)
  c.barZ(0x3b4148, 0, 0, 0.005, 0.11, 0.024, cast)
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2
    c.box(0x9aa1a8, Math.sin(a) * 0.036, Math.cos(a) * 0.036, 0.012, 0.014, 0.05, 0.014, {
      ...metal,
      rot: [0, 0, -a],
    })
  }
  c.box(0xffd22e, 0, 0.06, 0.016, 0.014, 0.034, 0.008, { glow: 0.8 })
  c.barZ(steel, 0, 0, 0.016, 0.03, 0.02, metal)
}
// Rotation of a part or bolt so that its own up axis follows `n`.
const yAxis = new T.Vector3(0, 1, 0)
export const alongN = (n: V3, out = new T.Quaternion()) =>
  out.setFromUnitVectors(yAxis, new T.Vector3(...n).normalize())
