// Every model has length 1, faces -z and is scaled by the caller.
import * as T from 'three'
import { clamp } from '../common/net'
import type { Root, World } from '../common/stage'
import type { Kind } from './data'
import { paleSpots, pigments } from './coat'
import { diver } from './diver'
import { blend, fin, Forge, loft, skin, tube, type Look, type Vec } from './forge'

export type Pose = {
  t: number
  dt: number
  speed: number // body lengths per second
  run: boolean
  turn: number // steering, -1 to 1
  land: boolean
  air: boolean
  rest: boolean
  tuck: boolean
  bite: number // 0 to 1, opens the mouth
  dash: boolean
  armed?: boolean
  flash: number
  ghost: number
  climb: number // vertical share of the motion
}
export type Beast = {
  root: Root
  tilt: Root
  paint: (id: number) => void
  act: (p: Pose) => void
  dispose: () => void
}
export type Rig = {
  w: World
  tilt: Root
  bend: T.Vector4
  ghost: { value: number }
  material: (o?: Look) => T.MeshStandardMaterial
  mesh: (parent: Root, g: T.BufferGeometry, m: T.Material) => T.Mesh
  joint: (parent: Root, p: Vec) => Root
}
// Paint helper: back, side and belly tones with a soft edge.
const shade =
  (back: number, side: number, belly: number, line = -0.1, soft = 0.28) =>
  (s: number) =>
    s > 0.35 ? blend(side, back, (s - 0.35) / 0.4) : blend(belly, side, (s - line + soft) / (soft * 2))
const speck = (u: number, a: number, n = 1) => {
  const v = Math.sin(u * 91.7 * n + Math.sin(a * 5) * 3.1) * Math.sin(a * Math.round(11 * n) + u * 57)
  return v
}
type Maker = (r: Rig) => (p: Pose) => void
let swing = 0
const tail = (r: Rig, p: Pose, base: number, gain: number, rate: number, lazy = 0.35) => {
  // One clock per body, so a change of speed never makes the tail jump.
  const effort = p.land || p.rest ? 0.25 : clamp(p.speed, 0, 5)
  r.bend.x += p.dt * (rate * (lazy + effort * 0.55) + (p.run ? 3 : 0))
  r.bend.y +=
    ((p.rest ? base * 0.3 : base + gain * Math.min(1, effort / 2.4)) - r.bend.y) * Math.min(1, p.dt * 6)
  r.bend.z += (-p.turn * 0.2 - r.bend.z) * Math.min(1, p.dt * 5)
  r.bend.w = p.flash
  swing = r.bend.x
  return swing
}
function sealRig(r: Rig, monk: boolean): ReturnType<Maker> {
  const finColor = monk ? 0x8b7966 : 0x6d7884,
    f = new Forge(),
    coat = (s: number, u: number, a = 0) => {
      if (monk) return shade(0x736252, 0xb29b80, 0xfff0d5, 0.08, 0.3)(s)
      const base = shade(0x5b6673, 0x8d99a5, 0xe6e8e4, -0.1, 0.35)(s)
      return speck(u, a, 1.5) > 0.34 && s < 0.6 && u > 0.12 ? blend(base, 0x3c4650, 0.65) : base
    }
  f.shape(
    loft(
      [
        [-0.5, 0.02, 0.018, 0.012, 0.002],
        [-0.485, 0.042, 0.032, 0.02, 0.004],
        [-0.44, monk ? 0.071 : 0.058, monk ? 0.064 : 0.046, 0.022, 0.006],
        [-0.375, monk ? 0.086 : 0.07, monk ? 0.088 : 0.066, 0.036, 0.006],
        [-0.27, 0.075, 0.07, 0.07, -0.002],
        [-0.1, 0.12, 0.11, 0.115],
        [0.08, 0.125, 0.115, 0.12],
        [0.25, 0.08, 0.075, 0.075],
        [0.38, 0.034, 0.032, 0.032],
        [0.42, 0.012, 0.014, 0.014],
      ],
      coat,
      60,
      26,
    ),
  )
  f.eyes(monk ? 0.063 : 0.05, 0.042, -0.4, monk ? 0.02 : 0.014, 0x3b2a20)
  f.add('ball', 0x20262c, [0, 0.022, -0.498], [0.036, 0.022, 0.02])
  for (const s of [1, -1])
    for (let i = 0; i < 3; i++)
      f.shape(
        tube(
          [
            [s * 0.03, -0.002 - i * 0.006, -0.478],
            [s * 0.065, -0.014 - i * 0.012, -0.468],
          ],
          0.0016,
          0.0008,
          0xf0efe8,
          4,
          2,
        ),
      )
  f.pair(
    () =>
      fin(
        [
          [0, -0.03, 0.035, 0.024],
          [0.08, 0, 0.055, 0.016],
          [0.15, 0.05, 0.075, 0.004],
        ],
        finColor,
      ),
    [0.018, 0, 0.39],
    [1.35, 0, -0.35],
  )
  r.mesh(r.tilt, f.build(), r.material({ wave: [-0.1, 1.6, 0], rough: 0.32 }))
  const jaw = r.joint(r.tilt, [0, -0.008, -0.37]),
    g = new Forge()
  g.shape(
    loft(
      [
        [-0.115, 0.018, 0.004, 0.012],
        [-0.09, 0.04, 0.006, 0.02],
        [-0.04, 0.056, 0.008, 0.03],
        [0.02, 0.058, 0.01, 0.034],
      ],
      0xdfe2de,
      12,
      14,
    ),
  )
  for (const s of [1, -1])
    for (let i = 0; !monk && i < 4; i++)
      g.add('cone', 0xfffdf0, [s * (0.018 + i * 0.008), 0.011, -0.1 + i * 0.02], [0.008, 0.022, 0.008])
  r.mesh(jaw, g.build(), r.material({ rough: 0.4 }))
  const fins = [1, -1].map((s) => {
    const j = r.joint(r.tilt, [s * 0.095, -0.045, -0.14])
    r.mesh(
      j,
      new Forge()
        .shape(
          fin(
            [
              [0, -0.045, 0.05, 0.03],
              [0.1, -0.03, 0.075, 0.02],
              [0.2, 0.03, 0.09, 0.01],
              [0.24, 0.07, 0.088, 0.003],
            ],
            finColor,
          ),
          [0, 0, 0],
          [1, 1, 1],
          [0, 0, (-s * Math.PI) / 2],
        )
        .build(),
      r.material({ side: T.DoubleSide, rough: 0.45 }),
    )
    return j
  })
  let k = 0
  return (p) => {
    tail(r, p, 0.02, 0.075, 5)
    k += p.dt * (p.land ? 5 + p.speed * 3 : 3)
    jaw.rotation.x = p.bite * 0.75
    const hump = p.land ? Math.sin(k) * Math.min(1, p.speed) : 0
    r.tilt.scale.y = 1 + hump * 0.08
    r.tilt.scale.z = 1 - hump * 0.05
    fins.forEach((j, i) => {
      const s = i ? -1 : 1
      j.rotation.y = -s * (p.run ? 0.95 : 0.55) + s * hump * 0.3
      j.rotation.z = -s * (p.land ? 0.15 : 0.35 + Math.sin(k + i) * 0.1) - p.turn * 0.3
    })
  }
}
const makers: Record<Kind, Maker> = {
  human: diver,
  fish(r) {
    const f = new Forge()
    const stripe = (s: number, u: number) => {
      const band = Math.abs(u - 0.3) < 0.035 || Math.abs(u - 0.58) < 0.045 || Math.abs(u - 0.84) < 0.025
      const edge = Math.abs(Math.abs(u - 0.3) - 0.047) < 0.012 || Math.abs(Math.abs(u - 0.58) - 0.057) < 0.013
      if (band) return 0xfff6e6
      if (edge) return 0x2a1c22
      return blend(0xffb347, 0xf2601f, 0.5 + s * 0.6)
    }
    f.shape(
      loft(
        [
          [-0.5, 0.012, 0.02, 0.02, -0.01],
          [-0.45, 0.05, 0.075, 0.06, -0.005],
          [-0.33, 0.093, 0.15, 0.14],
          [-0.12, 0.112, 0.205, 0.2],
          [0.08, 0.088, 0.17, 0.165],
          [0.23, 0.045, 0.09, 0.085],
          [0.31, 0.024, 0.062, 0.06],
          [0.35, 0.012, 0.06, 0.06],
        ],
        stripe,
        52,
        24,
      ),
    )
    const trim = (s: number, u: number) => (u > 0.86 || s < -0.82 ? 0x2a1c22 : blend(0xff8a2c, 0xffb75a, u))
    f.shape(
      fin(
        [
          [0, -0.2, 0.2, 0.03],
          [0.07, -0.13, 0.24, 0.02],
          [0.12, 0, 0.26, 0.012],
          [0.15, 0.12, 0.25, 0.004],
        ],
        trim,
      ),
      [0, 0.15, -0.03],
    )
    f.shape(
      fin(
        [
          [0, -0.06, 0.14, 0.024],
          [0.07, 0, 0.17, 0.014],
          [0.11, 0.08, 0.17, 0.004],
        ],
        trim,
      ),
      [0, -0.13, 0.05],
      [1, -1, 1],
    )
    f.shape(
      fin(
        [
          [-0.13, 0.09, 0.17, 0.004],
          [-0.08, 0.02, 0.18, 0.014],
          [0, -0.03, 0.13, 0.02],
          [0.08, 0.02, 0.18, 0.014],
          [0.13, 0.09, 0.17, 0.004],
        ],
        (s) => (s < -0.75 ? 0x2a1c22 : 0xff9a3c),
      ),
      [0, 0, 0.33],
    )
    f.eyes(0.072, 0.045, -0.355, 0.036, 0xffd27a)
    f.add('ring', 0xb53f16, [0, -0.022, -0.492], [0.05, 0.034, 0.05])
    r.mesh(r.tilt, f.build(), r.material({ wave: [-0.2, 1.7, 0], rough: 0.34 }))
    const side = [1, -1].map((s) => {
      const j = r.joint(r.tilt, [s * 0.1, -0.03, -0.16]),
        g = new Forge()
      g.shape(
        fin(
          [
            [0, -0.05, 0.05, 0.02],
            [0.09, -0.02, 0.09, 0.012],
            [0.15, 0.03, 0.1, 0.003],
          ],
          trim,
        ),
        [0, 0, 0],
        [1, 1, 1],
        [0, 0, s * -1.9],
      )
      r.mesh(j, g.build(), r.material({ side: T.DoubleSide, rough: 0.4 }))
      return j
    })
    return (p) => {
      tail(r, p, 0.03, 0.075, 9)
      side.forEach((j, i) => {
        const s = i ? -1 : 1
        j.rotation.y = s * (-0.5 + Math.sin(p.t * (p.run ? 4 : 9) + i) * (p.run ? 0.1 : 0.45))
        j.rotation.z = s * Math.sin(p.t * 7) * 0.2
      })
    }
  },
  tang(r) {
    const f = new Forge(),
      ink = 0x10214e,
      blue = 0x1277ed,
      gold = 0xffcc26
    // A deep, laterally flattened body with a forked dark marking and yellow tail.
    f.shape(
      loft(
        [
          [-0.5, 0.002, 0.006, 0.005],
          [-0.44, 0.044, 0.076, 0.05],
          [-0.33, 0.08, 0.164, 0.118],
          [-0.16, 0.105, 0.233, 0.195],
          [0.015, 0.097, 0.213, 0.19],
          [0.185, 0.059, 0.112, 0.102],
          [0.295, 0.022, 0.047, 0.05],
          [0.34, 0.013, 0.03, 0.026],
        ],
        (s, u) => {
          if (
            s > 0.8 ||
            (Math.abs(s - (0.54 - u * 0.68)) < 0.18 && u > 0.23) ||
            (u > 0.46 &&
              (u - 0.61) ** 2 * 31 + (s - 0.38) ** 2 * 2.8 < 1 &&
              (u - 0.59) ** 2 * 105 + (s - 0.49) ** 2 * 22 > 1)
          )
            return ink
          return blend(0x2acfff, blue, s + 0.68)
        },
        50,
        28,
      ),
    )
    f.shape(
      fin(
        [
          [-0.147, 0.138, 0.17, 0.003],
          [-0.08, 0.03, 0.161, 0.011],
          [0, -0.05, 0.15, 0.019],
          [0.08, 0.03, 0.161, 0.011],
          [0.147, 0.138, 0.17, 0.003],
        ],
        (s, u) => (Math.abs(s) > 0.85 || u < 0.08 || u > 0.92 ? ink : gold),
      ),
      [0, 0, 0.33],
    )
    for (const sign of [-1, 1])
      f.shape(
        fin(
          [
            [0, -0.27, 0.24, 0.024],
            [0.095, -0.2, 0.207, 0.018],
            [0.127, -0.07, 0.115, 0.003],
          ],
          (s, u) => (u > 0.74 ? ink : blue),
        ),
        [0, sign * 0.13, -0.06],
        [1, sign, 1],
      )
    f.eyes(0.077, 0.065, -0.343, 0.028, 0x6ca4d1)
    r.mesh(r.tilt, f.build(), r.material({ wave: [-0.2, 1.7, 0], rough: 0.31 }))
    const fins = flippers(
      r,
      [0.085, -0.04, -0.21],
      fin(
        [
          [0, -0.036, 0.02, 0.012],
          [0.07, 0, 0.08, 0.007],
          [0.114, 0.06, 0.104, 0.003],
        ],
        (s, u) => (u > 0.6 ? gold : ink),
      ),
      0.62,
    )
    return (p) => {
      tail(r, p, 0.025, 0.07, 10)
      fins(p)
    }
  },
  tuna(r) {
    const f = new Forge(),
      gold = 0xffc832,
      back = 0x164265
    f.shape(
      loft(
        [
          [-0.5, 0.001, 0.002, 0.002],
          [-0.427, 0.05, 0.06, 0.04],
          [-0.31, 0.102, 0.11, 0.094],
          [-0.14, 0.118, 0.138, 0.126],
          [0.056, 0.083, 0.105, 0.085],
          [0.225, 0.035, 0.048, 0.041],
          [0.325, 0.022, 0.017, 0.019],
          [0.36, 0.008, 0.012, 0.012],
        ],
        (s, u) => {
          if (Math.abs(s - 0.09) < 0.08 && u > 0.22) return gold
          if (s < 0 && Math.sin(u * 88) > 0.9) return 0xb7d2db
          return shade(back, 0x72b9cb, 0xe9f7fb, 0.13, 0.3)(s)
        },
        44,
        22,
      ),
    )
    f.shape(
      fin(
        [
          [-0.208, 0.138, 0.16, 0.003],
          [-0.118, 0.06, 0.103, 0.01],
          [0, -0.02, 0.048, 0.024],
          [0.118, 0.06, 0.103, 0.01],
          [0.208, 0.138, 0.16, 0.003],
        ],
        (s) => (s < -0.72 ? back : gold),
        18,
      ),
      [0, 0, 0.34],
    )
    f.shape(
      fin(
        [
          [0, -0.09, 0.064, 0.02],
          [0.06, -0.023, 0.035, 0.012],
          [0.115, 0.031, 0.04, 0.002],
        ],
        back,
      ),
      [0, 0.112, -0.155],
    )
    for (const side of [-1, 1]) {
      f.shape(
        fin(
          [
            [0, -0.07, 0.023, 0.02],
            [0.084, -0.01, 0.026, 0.007],
            [0.183, 0.111, 0.122, 0.003],
          ],
          gold,
        ),
        [0, side * 0.084, 0.05],
        [1, side, 1],
      )
      for (let i = 0; i < 6; i++)
        f.shape(
          fin(
            [
              [0, 0, 0.026, 0.01],
              [0.027, 0.02, 0.024, 0.001],
            ],
            gold,
            4,
            4,
          ),
          [0, side * (0.073 - i * 0.011), 0.117 + i * 0.033],
          [1, side, 1],
        )
    }
    f.eyes(0.084, 0.026, -0.36, 0.019, 0xffda69)
    r.mesh(r.tilt, f.build(), r.material({ wave: [-0.15, 1.6, 0], rough: 0.24, metal: 0.22 }))
    const fins = flippers(
      r,
      [0.096, -0.02, -0.23],
      fin(
        [
          [0, -0.015, 0.04, 0.018],
          [0.065, 0.05, 0.088, 0.01],
          [0.155, 0.206, 0.222, 0.002],
        ],
        back,
      ),
      0.32,
    )
    return (p) => {
      tail(r, p, 0.04, 0.075, 6)
      fins(p)
    }
  },
  lionfish(r) {
    const f = new Forge(),
      red = 0x9e342e,
      ivory = 0xffedcf
    const bands = (s: number, u: number) =>
      Math.sin(u * 51 + s * 2.4) > 0.2 ? ivory : blend(red, 0xeb7b47, u)
    f.shape(
      loft(
        [
          [-0.5, 0.012, 0.012, 0.014, -0.055],
          [-0.43, 0.085, 0.068, 0.078, -0.036],
          [-0.33, 0.123, 0.145, 0.125],
          [-0.145, 0.15, 0.186, 0.152],
          [0.042, 0.115, 0.142, 0.108],
          [0.202, 0.063, 0.07, 0.058],
          [0.305, 0.035, 0.053, 0.034],
        ],
        bands,
        64,
        24,
      ),
    )
    f.shape(
      fin(
        [
          [-0.13, 0.12, 0.147, 0.003],
          [-0.075, 0.003, 0.188, 0.012],
          [0, -0.05, 0.201, 0.02],
          [0.075, 0.003, 0.188, 0.012],
          [0.13, 0.12, 0.147, 0.003],
        ],
        bands,
      ),
      [0, 0, 0.29],
    )
    for (let i = 0; i < 11; i++) {
      const z = -0.26 + i * 0.048,
        tip = 0.36 - Math.abs(i - 4) * 0.027
      f.shape(
        tube(
          [
            [0, 0.06, z],
            [0, tip * 0.74, z + 0.03],
            [0, tip, z + 0.092],
          ],
          0.011,
          0.002,
          bands,
          5,
          14,
        ),
      )
    }
    f.eyes(0.112, 0.073, -0.352, 0.03, 0xf68f55)
    r.mesh(r.tilt, f.build(), r.material({ wave: [-0.2, 1.7, 0], rough: 0.43 }))
    const fins = flippers(
      r,
      [0.095, -0.032, -0.202],
      fin(
        [
          [0, -0.046, 0.075, 0.025],
          [0.17, -0.005, 0.31, 0.016],
          [0.29, 0.023, 0.34, 0.01],
          [0.345, 0.115, 0.268, 0.003],
        ],
        (s, u) => (Math.sin(u * 34 + s * 2) > 0.25 ? ivory : red),
        28,
        22,
      ),
      0.36,
    )
    return (p) => {
      tail(r, p, 0.035, 0.06, 5)
      fins(p)
    }
  },
  turtle(r) {
    const shell = new T.SphereGeometry(0.5, 110, 64),
      at = shell.getAttribute('position'),
      tint = new Float32Array(at.count * 3),
      c = new T.Color()
    // Hexagonal scutes drawn from the nearest of a few centres.
    const heart: [number, number][] = [
      [0, -0.34],
      [0, -0.12],
      [0, 0.11],
      [0, 0.32],
      [0.24, -0.26],
      [0.27, 0],
      [0.24, 0.25],
      [-0.24, -0.26],
      [-0.27, 0],
      [-0.24, 0.25],
    ]
    for (let i = 0; i < at.count; i++) {
      const x = at.getX(i),
        y = at.getY(i),
        z = at.getZ(i)
      const d = heart.map(([a, b]) => Math.hypot(x - a, z - b)).sort((a, b) => a - b)
      const seam = clamp((d[1] - d[0]) * 14, 0, 1)
      c.setHex(
        y < -0.06
          ? 0xe9d59a
          : Math.hypot(x, z) > 0.445
            ? 0xa9874a
            : blend(0x3c2a17, blend(0xa8753a, 0x5f7d3c, clamp(d[0] * 5, 0, 1)), seam),
      )
      tint.set([c.r, c.g, c.b], i * 3)
      at.setXYZ(
        i,
        x * 0.74,
        y > 0 ? y * 0.5 + seam * 0.012 : y * 0.24,
        z * (z > 0 ? 0.82 + 0.12 * (1 - Math.abs(x) * 2) : 0.76),
      )
    }
    shell.setAttribute('color', new T.BufferAttribute(tint, 3))
    shell.computeVertexNormals()
    const body = r.joint(r.tilt, [0, 0, 0.04])
    r.mesh(body, new Forge().shape(shell).build(), r.material({ rough: 0.42 }))
    const scale = (s: number, u: number, a = 0) =>
      speck(u, a, 0.8) > 0.12 ? 0x4c6a3a : s < -0.3 ? 0xe4dba6 : 0x9fae6c
    const head = r.joint(body, [0, 0.03, -0.36]),
      h = new Forge()
    h.shape(
      loft(
        [
          [-0.18, 0.008, 0.014, 0.02, -0.015],
          [-0.165, 0.032, 0.035, 0.034, -0.008],
          [-0.12, 0.056, 0.058, 0.044, 0.004],
          [-0.06, 0.058, 0.056, 0.046, 0.004],
          [0, 0.042, 0.042, 0.04],
          [0.08, 0.05, 0.045, 0.045],
        ],
        scale,
        26,
        20,
      ),
    )
    h.eyes(0.043, 0.024, -0.118, 0.014, 0x6b4a22)
    r.mesh(head, h.build(), r.material({ rough: 0.5 }))
    const flipper = (long: number, wide: number) =>
      fin(
        [
          [0, -wide * 0.4, wide * 0.5, 0.045],
          [long * 0.35, -wide * 0.55, wide * 0.5, 0.036],
          [long * 0.75, -wide * 0.1, wide * 0.72, 0.022],
          [long, wide * 0.5, wide * 0.8, 0.005],
        ],
        (s, u) => scale(s > 0 ? 1 : 0.2, u * 1.3, s * 3),
      )
    const limb = (x: number, z: number, long: number, wide: number, back: boolean) =>
      [1, -1].map((s) => {
        const j = r.joint(body, [x * s, -0.03, z])
        r.mesh(
          j,
          new Forge().shape(flipper(long, wide), [0, 0, 0], [1, 1, 1], [0, 0, (-s * Math.PI) / 2]).build(),
          r.material({ side: T.DoubleSide, rough: 0.55 }),
        )
        j.rotation.order = 'YZX'
        return (p: Pose, k: number) => {
          const f = p.tuck ? 1 : 0
          j.scale.setScalar(clamp(j.scale.x + (1 - f * 0.86 - j.scale.x) * Math.min(1, p.dt * 14), 0.1, 1))
          const go = Math.min(1, p.speed * 1.4 + 0.15)
          if (p.land) {
            j.rotation.y =
              s *
              ((back ? -0.8 : -0.35) +
                Math.sin(k * 1.2 + (s > 0 ? 0 : Math.PI) + (back ? Math.PI : 0)) * 0.55 * go)
            j.rotation.z = -s * 0.16
          } else if (back) {
            j.rotation.y = s * (-0.9 - Math.sin(k) * 0.15)
            j.rotation.z = Math.sin(k * 0.8) * 0.12
          } else {
            j.rotation.y = s * (-0.35 - Math.cos(k) * 0.4 * go)
            j.rotation.z = s * (Math.sin(k) * 0.75 * go + 0.05)
          }
        }
      })
    const limbs = [...limb(0.25, -0.2, 0.42, 0.17, false), ...limb(0.23, 0.26, 0.2, 0.14, true)]
    r.mesh(
      body,
      new Forge()
        .shape(
          loft(
            [
              [0.36, 0.05, 0.03, 0.02, -0.02],
              [0.42, 0.03, 0.02, 0.015, -0.02],
              [0.48, 0.006, 0.006, 0.006, -0.02],
            ],
            scale,
            8,
            10,
          ),
        )
        .build(),
      r.material(),
    )
    let k = 0
    return (p) => {
      k += p.dt * (p.land ? 5 : 2 + p.speed * 2.2 + (p.run ? 2.4 : 0))
      limbs.forEach((q) => q(p, k))
      const tuck = p.tuck ? 1 : 0
      head.position.z += (-0.36 + tuck * 0.17 - head.position.z) * Math.min(1, p.dt * 12)
      head.scale.setScalar(1 - (head.position.z + 0.36) * 1.4)
      head.rotation.y = -p.turn * 0.5 + Math.sin(p.t * 0.7) * 0.1
      head.rotation.x = -p.bite * 0.3 + Math.sin(p.t * 1.1) * 0.05
      body.position.y = p.land ? 0 : Math.sin(k) * 0.014 * Math.min(1.5, p.speed)
    }
  },
  crab(r) {
    const body = r.joint(r.tilt, [0, 0.02, 0]),
      f = new Forge(),
      red = (s: number, u: number, a = 0) =>
        s < -0.15 ? 0xffd9a8 : speck(u, a) > 0.42 ? 0xffa36a : blend(0xc9341f, 0xef6a3a, u)
    f.shape(
      loft(
        [
          [-0.2, 0.14, 0.02, 0.02, 0.01],
          [-0.17, 0.26, 0.055, 0.05],
          [-0.07, 0.36, 0.115, 0.08],
          [0.06, 0.33, 0.12, 0.085],
          [0.17, 0.21, 0.075, 0.06],
          [0.22, 0.08, 0.02, 0.02],
        ],
        red,
        26,
        30,
      ),
    )
    for (const s of [1, -1]) {
      for (let i = 0; i < 4; i++)
        f.add(
          'cone',
          0xffc08a,
          [s * (0.27 + i * 0.026), 0.035, -0.145 + i * 0.05],
          [0.035, 0.07, 0.035],
          [0, 0, -s * 1.25],
        )
      f.add('pole', 0xd5492c, [s * 0.085, 0.12, -0.185], [0.024, 0.12, 0.024], [-0.2, 0, 0])
      f.add('ball', 0x0a0c10, [s * 0.085, 0.195, -0.2], [0.062, 0.075, 0.062])
      f.add('bead', 0xffffff, [s * 0.098, 0.215, -0.225], [0.022, 0.024, 0.02])
      f.add('ball', 0xffc9a0, [s * 0.04, 0.005, -0.2], [0.05, 0.05, 0.03])
    }
    r.mesh(body, f.build(), r.material({ rough: 0.36 }))
    const legs: { hip: Root; knee: Root; s: number; i: number }[] = []
    for (const s of [1, -1])
      for (let i = 0; i < 4; i++) {
        const hip = r.joint(body, [s * 0.27, -0.01, -0.09 + i * 0.075]),
          a = new Forge(),
          b = new Forge()
        a.shape(
          tube(
            [
              [0, 0, 0],
              [s * 0.09, 0.035, 0],
              [s * 0.18, 0.05, 0],
            ],
            0.033,
            0.024,
            (c) => (c > 0 ? 0xe0532f : 0xffb98c),
            8,
            5,
          ),
        )
        const knee = r.joint(hip, [s * 0.18, 0.05, 0])
        b.shape(
          tube(
            [
              [0, 0, 0],
              [s * 0.08, -0.07, 0],
              [s * 0.12, -0.19, 0],
            ],
            0.024,
            0.006,
            (_, u) => blend(0xe0532f, 0x5c1c14, u * u),
            8,
            6,
          ),
        )
        r.mesh(hip, a.build(), r.material({ rough: 0.4 }))
        r.mesh(knee, b.build(), r.material({ rough: 0.4 }))
        hip.rotation.y = -s * (i - 1.4) * 0.38
        legs.push({ hip, knee, s, i })
      }
    const arms = [1, -1].map((s) => {
      const arm = r.joint(body, [s * 0.24, 0.02, -0.14]),
        a = new Forge()
      a.shape(
        tube(
          [
            [0, 0, 0],
            [s * 0.12, 0.03, -0.05],
            [s * 0.13, 0.03, -0.15],
          ],
          0.036,
          0.04,
          0xdc4c2a,
          9,
          8,
        ),
      )
      r.mesh(arm, a.build(), r.material({ rough: 0.4 }))
      const hand = r.joint(arm, [s * 0.13, 0.03, -0.16]),
        big = s > 0 ? 1.18 : 0.92,
        claw = (up: number) =>
          loft(
            [
              [-0.2, 0.004, 0.004, 0.004, up * 0.012],
              [-0.15, 0.022, 0.026, 0.022, up * 0.034],
              [-0.08, 0.036, 0.034, 0.03, up * 0.04],
              [0, 0.045, 0.034, 0.03, up * 0.012],
            ],
            (_, u) => (u < 0.3 ? 0x5c1c14 : blend(0x8c2416, 0xef6a3a, u)),
            14,
            12,
          )
      const palm = new Forge()
      palm.add('ball', 0xe65a34, [0, 0, -0.03], [0.12, 0.115, 0.15])
      palm.shape(claw(-1), [0, -0.012, -0.075])
      r.mesh(hand, palm.build(), r.material({ rough: 0.35 }))
      const thumb = r.joint(hand, [0, 0.022, -0.07])
      r.mesh(thumb, new Forge().shape(claw(1)).build(), r.material({ rough: 0.35 }))
      hand.scale.setScalar(big)
      return { arm, hand, thumb, s }
    })
    let k = 0
    return (p) => {
      k += p.dt * Math.min(20, 2 + p.speed * 7)
      const go = Math.min(1, p.speed * 0.8)
      for (const { hip, knee, s, i } of legs) {
        const w = k + i * 1.57 + (s > 0 ? 0 : Math.PI)
        hip.rotation.z = s * (0.12 + Math.max(0, Math.sin(w)) * 0.5 * go)
        hip.rotation.y = -s * (i - 1.4) * 0.38 + Math.cos(w) * 0.3 * go
        knee.rotation.z = s * (-0.05 - Math.max(0, Math.sin(w)) * 0.35 * go) + (p.air ? s * 0.6 : 0)
      }
      for (const { arm, hand, thumb, s } of arms) {
        const snap = Math.max(0, Math.sin(p.t * 1.7 + s)) ** 8 * 0.4
        arm.rotation.x = p.bite * 0.5 + Math.sin(p.t * 1.3 + s) * 0.07 - (p.dash ? 0.4 : 0)
        arm.rotation.y = -s * (0.25 * p.bite) + s * 0.12
        hand.rotation.y = s * 0.35
        thumb.rotation.x = -0.12 - snap - (1 - Math.abs(p.bite * 2 - 1)) * 0.75 - (p.dash ? 0.6 : 0)
      }
      body.position.y = 0.02 + Math.abs(Math.sin(k)) * 0.02 * go
      body.rotation.z = Math.sin(k) * 0.05 * go
      body.scale.y = 1 + Math.sin(p.t * 2) * 0.015
    }
  },
  octopus(r) {
    const head = r.joint(r.tilt, [0, 0.02, 0]),
      f = new Forge(),
      hide = (s: number, u: number, a = 0) =>
        speck(u, a, 0.7) > 0.45 ? 0xffb199 : blend(0xf08a78, 0xb03a54, clamp(0.5 + s * 0.5 - u * 0.1, 0, 1))
    // Mantle leans back over the arms.
    f.shape(
      loft(
        [
          [-0.134, 0, 0, 0, 0.02],
          [-0.12, 0.05, 0.05, 0.05, 0.02],
          [-0.07, 0.115, 0.11, 0.09, 0.04],
          [0.02, 0.12, 0.125, 0.09, 0.07],
          [0.14, 0.17, 0.17, 0.13, 0.12],
          [0.27, 0.17, 0.165, 0.14, 0.14],
          [0.37, 0.1, 0.1, 0.09, 0.13],
          [0.42, 0, 0, 0, 0.12],
        ],
        hide,
        40,
        28,
      ),
    )
    for (const s of [1, -1]) {
      f.add('ball', 0xe07a70, [s * 0.09, 0.135, -0.045], [0.085, 0.09, 0.09])
      f.add('ball', 0xffe9b0, [s * 0.112, 0.145, -0.062], [0.056, 0.064, 0.066])
      f.add('box', 0x120c10, [s * 0.137, 0.145, -0.072], [0.012, 0.016, 0.046])
      f.add('bead', 0xffffff, [s * 0.138, 0.16, -0.084], [0.012, 0.014, 0.014])
    }
    f.shape(
      tube(
        [
          [0.1, 0.03, 0.02],
          [0.15, 0.03, 0.06],
          [0.16, 0.05, 0.11],
        ],
        0.035,
        0.026,
        0xd86a68,
        9,
        6,
      ),
    )
    r.mesh(head, f.build(), r.material({ rough: 0.38 }))
    // Eight arms bent on the GPU: every vertex stores its arm angle, the distance along it and its ring angle.
    const rows = 26,
      sides = 9,
      data: number[] = [],
      tint: number[] = [],
      index: number[] = [],
      c = new T.Color()
    for (let k = 0; k < 8; k++) {
      const base = (k * (sides + 1) * (rows + 1)) | 0
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= sides; i++) {
          const a = (i / sides) * Math.PI * 2
          data.push(((k + 0.5) / 8) * Math.PI * 2, j / rows, a)
          c.setHex(
            Math.cos(a) < -0.45
              ? Math.floor(j * 0.9) % 2
                ? 0xffe3d2
                : 0xe9a79b
              : blend(0xc24b5e, 0xf29a84, j / rows),
          )
          tint.push(c.r, c.g, c.b)
          if (j < rows && i < sides) {
            const q = base + j * (sides + 1) + i
            index.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1)
          }
        }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(data, 3))
    g.setAttribute(
      'normal',
      new T.Float32BufferAttribute(
        data.map(() => 0.5),
        3,
      ),
    )
    g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
    g.setIndex(index)
    g.boundingSphere = new T.Sphere(new T.Vector3(), 0.9)
    const pose = { value: new T.Vector4(0, 0, 0, 0) },
      m = r.material({ rough: 0.42 }),
      before = m.onBeforeCompile
    m.customProgramCacheKey = () => 'octopus-arms'
    m.onBeforeCompile = (s, q) => {
      before.call(m, s, q)
      s.uniforms.pose = pose
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform vec4 pose; // time, stretch, spread on the ground, curl
          vec3 arm(float a, float u){
            float reach = u * .46, wave = sin(pose.x * 2.2 - u * 5. + a * 3.) * u;
            vec3 open = vec3(sin(a) * (.05 + reach * .85), -.02 - .05 * sin(u * 3.1) + .03 * u * u + max(0., wave) * .05, -cos(a) * (.05 + reach * .85));
            open += vec3(cos(a), 0., sin(a)) * (sin(u * 5. + a * 2. + pose.x * .9) * .07 * u);
            float pulse = .5 + .5 * sin(pose.x * 5.);
            vec3 jet = vec3(sin(a) * (.05 + .1 * sin(u * 2.6) * (1.1 - pose.y * pulse * .75)), -.01 - cos(a) * (.04 + .08 * sin(u * 2.6) * (1.1 - pose.y * pulse * .75)), -.04 - u * .5);
            jet += vec3(sin(pose.x * 3. - u * 6. + a), cos(pose.x * 2.6 - u * 6. + a), 0.) * .03 * u;
            jet.z = -jet.z * -1.;
            return mix(jet, open, pose.z);
          }`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `
          vec3 c0 = arm(position.x, position.y), c1 = arm(position.x, position.y + .03);
          vec3 along = normalize(c1 - c0), sideways = normalize(cross(along, vec3(.02, 1., .03))), above = cross(sideways, along);
          vec3 objectNormal = sideways * sin(position.z) + above * cos(position.z);`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = c0 + objectNormal * (.034 * pow(1. - position.y, .8) + .004);`,
        )
        // The arm geometry stores angles instead of xyz. Unwrap each arm in body-length units.
        .replace(
          'vSkin = position;',
          `vSkin = vec3(
            vec2(cos(position.x), sin(position.x)) * .08 +
            vec2(cos(position.z), sin(position.z)) * (.034 * (1. - position.y) + .004),
            position.y * .46
          );`,
        )
    }
    const arms = r.mesh(r.tilt, g, m)
    arms.customDepthMaterial = undefined as never
    arms.castShadow = false
    return (p) => {
      const jet = p.speed > 1.1 && !p.land ? 1 : 0
      pose.value.x += p.dt * (0.7 + Math.min(3, p.speed) * 0.55)
      pose.value.y += (jet - pose.value.y) * Math.min(1, p.dt * 4)
      pose.value.z += (1 - jet - pose.value.z) * Math.min(1, p.dt * 5)
      // It travels mantle first: the whole animal turns around while jetting.
      const back = 1 - pose.value.z
      r.tilt.children.forEach((o) => (o.rotation.y = Math.PI * back))
      const pulse = Math.sin(pose.value.x * 5)
      head.scale.set(
        1 - pulse * 0.05 * back,
        1 - pulse * 0.05 * back + Math.sin(p.t * 1.6) * 0.02,
        1 + pulse * 0.07 * back,
      )
      head.rotation.x = -0.35 * pose.value.z
      head.position.y = 0.03 + Math.sin(p.t * 1.6) * 0.008
      r.bend.w = p.flash
    }
  },
  ray(r) {
    // One sheet from wing tip to wing tip. The stroke travels outward and backward.
    const nx = 48,
      nz = 30,
      pos: number[] = [],
      tint: number[] = [],
      index: number[] = [],
      c = new T.Color()
    const lead = (u: number) => -0.4 + 0.42 * u ** 1.5 + 0.018 * Math.cos(u * 9),
      trail = (u: number) => 0.2 - 0.3 * Math.sin(Math.min(1, u) * 1.9) ** 1.4 * 0.62 + 0.02 * u
    for (const up of [1, -1])
      for (let j = 0; j <= nz; j++)
        for (let i = 0; i <= nx; i++) {
          const x = (i / nx) * 2 - 1,
            u = Math.abs(x),
            v = j / nz,
            a = lead(u),
            b = Math.max(a + 0.004, trail(u)),
            hump = Math.exp(-((u / 0.26) ** 2)) * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.08)) ** 0.8
          const thick = (0.012 * (1 - u) + 0.085 * hump) * Math.min(1, Math.sin(Math.PI * clamp(v, 0, 1)) * 3)
          pos.push(x * 0.52, up > 0 ? thick : -thick * 0.45, a + (b - a) * v)
          const spots = Math.sin(x * 31 + Math.sin(v * 9) * 2) * Math.sin(v * 27 + x * 6)
          c.setHex(
            up > 0
              ? spots > 0.52 && u > 0.12
                ? 0x9fdcff
                : blend(0x2f4f74, 0x1b2f4c, u + v * 0.2)
              : blend(0xf6f1e6, 0xc9d3da, u),
          )
          tint.push(c.r, c.g, c.b)
          if (i < nx && j < nz) {
            const q = (up > 0 ? 0 : (nx + 1) * (nz + 1)) + j * (nx + 1) + i
            if (up > 0) index.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2)
            else index.push(q, q + 1, q + nx + 1, q + 1, q + nx + 2, q + nx + 1)
          }
        }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(tint, 3))
    g.setIndex(index)
    g.computeVertexNormals()
    g.boundingSphere = new T.Sphere(new T.Vector3(), 0.8)
    const flap = { value: new T.Vector4(0, 0, 0, 0) },
      m = r.material({ rough: 0.36 }),
      before = m.onBeforeCompile
    m.customProgramCacheKey = () => 'ray-wings' + (m.transparent ? 't' : '')
    m.onBeforeCompile = (s, q) => {
      before.call(m, s, q)
      s.uniforms.flap = flap
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec4 flap;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
        { float u = abs(position.x) / .52; transformed.y += sin(flap.x - u * 1.7 - position.z * 2.6) * flap.y * u * u + flap.z * u * u;
          transformed.x *= 1. - flap.y * .3 * u * abs(sin(flap.x - u)); }`,
        )
    }
    r.mesh(r.tilt, g, m)
    const f = new Forge()
    f.shape(
      tube(
        [
          [0, 0.012, 0.14],
          [0, 0.014, 0.3],
          [0, 0.006, 0.48],
          [0, 0, 0.64],
        ],
        0.02,
        0.003,
        (s) => (s > 0 ? 0x1b2f4c : 0x8a97a5),
        8,
        16,
      ),
    )
    f.shape(
      fin(
        [
          [0, -0.01, 0.02, 0.012],
          [0.03, 0.012, 0.03, 0.006],
          [0.05, 0.03, 0.036, 0.002],
        ],
        0xf2e5c4,
      ),
      [0, 0.012, 0.27],
      [1, 1, 1],
      [0.9, 0, 0],
    )
    f.eyes(0.075, 0.074, -0.245, 0.017, 0xf6d27a)
    r.mesh(r.tilt, f.build(), r.material({ wave: [0.05, 1.3, 0], rough: 0.4 }))
    return (p) => {
      tail(r, p, 0.03, 0.05, 3)
      if (p.dash) r.bend.y = 0.3
      flap.value.x += p.dt * (p.rest || p.speed < 0.2 ? 1.2 : 2.6 + p.speed * 1.4 + (p.run ? 2 : 0))
      const want = p.rest ? 0.012 : 0.05 + Math.min(0.16, p.speed * 0.07)
      flap.value.y += (want - flap.value.y) * Math.min(1, p.dt * 4)
      flap.value.z += ((p.rest ? -0.02 : p.climb * 0.08) - flap.value.z) * Math.min(1, p.dt * 3)
    }
  },
  penguin(r) {
    // Upright on land, a torpedo in the water: the caller pitches the whole body.
    const body = r.joint(r.tilt, [0, 0, 0]),
      f = new Forge(),
      coat = (s: number, u: number, a = 0) => {
        const side = Math.abs(Math.sin(a))
        return s < -0.05 - side * 0.1
          ? u < 0.32
            ? blend(0xffc45e, 0xfdfbf4, u * 3.4)
            : 0xfdfbf4
          : blend(0x2a3140, 0x3d4a60, s)
      }
    f.shape(
      loft(
        [
          [-0.27, 0.05, 0.05, 0.05],
          [-0.23, 0.08, 0.082, 0.086],
          [-0.1, 0.13, 0.125, 0.14, -0.005],
          [0.1, 0.165, 0.15, 0.185, -0.012],
          [0.28, 0.135, 0.13, 0.15, -0.005],
          [0.4, 0.06, 0.06, 0.055],
          [0.44, 0.008, 0.008, 0.008],
        ],
        coat,
        48,
        26,
      ),
    )
    f.shape(
      fin(
        [
          [0, -0.03, 0.03, 0.05],
          [0.06, -0.02, 0.02, 0.02],
          [0.09, 0, 0.004, 0.004],
        ],
        0x20242e,
      ),
      [0, 0, 0.42],
      [1, 1, 1],
      [1.57, 0, 0],
    )
    r.mesh(body, f.build(), r.material({ rough: 0.4 }))
    const head = r.joint(body, [0, 0, -0.25]),
      h = new Forge()
    h.shape(
      loft(
        [
          [-0.15, 0.012, 0.012, 0.012, 0.01],
          [-0.125, 0.055, 0.06, 0.055, 0.01],
          [-0.06, 0.088, 0.092, 0.085, 0.01],
          [0, 0.084, 0.086, 0.086],
          [0.05, 0.075, 0.075, 0.075],
        ],
        (s, u, a) => (s < 0.4 && Math.abs(Math.sin(a)) > 0.6 && u > 0.42 && u < 0.92 ? 0xffb52e : 0x20242e),
        36,
        40,
      ),
    )
    h.shape(
      loft(
        [
          [-0.25, 0.004, 0.005, 0.005, -0.006],
          [-0.2, 0.014, 0.016, 0.012, 0],
          [-0.12, 0.026, 0.026, 0.02, 0.004],
        ],
        (s) => (s < 0 ? 0xff8a3c : 0x2b2b33),
        10,
        12,
      ),
    )
    h.eyes(0.066, 0.034, -0.09, 0.0165, 0x7a3c20)
    r.mesh(head, h.build(), r.material({ rough: 0.4 }))
    const wing = [1, -1].map((s) => {
      const j = r.joint(body, [s * 0.125, 0.02, -0.12])
      r.mesh(
        j,
        new Forge()
          .shape(
            fin(
              [
                [0, -0.045, 0.06, 0.028],
                [0.12, -0.04, 0.075, 0.02],
                [0.24, 0, 0.07, 0.012],
                [0.3, 0.04, 0.06, 0.003],
              ],
              (c, u) => (c > 0.75 || u > 0.95 ? 0xf2f2ee : 0x2a3140),
            ),
            [0, 0, 0],
            [1, 1, 1],
            [0, 0, (-s * Math.PI) / 2],
          )
          .build(),
        r.material({ side: T.DoubleSide, rough: 0.42 }),
      )
      return j
    })
    const feet = [1, -1].map((s) => {
      const j = r.joint(body, [s * 0.07, -0.06, 0.38]),
        q = new Forge()
      q.add('ball', 0xff8f3a, [0, -0.045, 0.05], [0.09, 0.15, 0.035])
      for (const k of [-1, 0, 1]) q.add('ball', 0xf37a24, [k * 0.026, -0.11, 0.048], [0.028, 0.06, 0.03])
      r.mesh(j, q.build(), r.material({ rough: 0.6 }))
      return j
    })
    let k = 0
    return (p) => {
      const slide = p.land && p.run && p.speed > 2,
        up = p.land && !slide
      k += p.dt * (up ? 9 * Math.min(1.4, p.speed + 0.1) : 5 + p.speed * 1.4)
      body.rotation.x += ((up ? 1.42 : 0) - body.rotation.x) * Math.min(1, p.dt * 9)
      body.rotation.y = up ? Math.sin(k) * 0.14 : 0
      head.rotation.x += ((up ? -1.3 : 0) - head.rotation.x) * Math.min(1, p.dt * 9)
      head.rotation.y = -p.turn * 0.4 + (up ? Math.sin(p.t * 0.8) * 0.3 : 0)
      body.rotation.z = up ? 0 : -p.turn * 0.4
      body.position.y +=
        ((up ? 0.2 + Math.abs(Math.sin(k)) * 0.018 : slide ? -0.03 : 0) - body.position.y) *
        Math.min(1, p.dt * 12)
      wing.forEach((j, i) => {
        const s = i ? -1 : 1
        if (up) {
          j.rotation.set(0, -s * 1.25 + s * Math.sin(k) * 0.12, s * (0.1 + Math.sin(p.t * 1.3) * 0.04))
        } else
          j.rotation.set(
            0,
            -s * (p.dash || slide ? 1.25 : 0.45),
            s * (p.dash || slide ? 0 : Math.sin(k) * 0.7),
          )
      })
      feet.forEach(
        (j, i) =>
          (j.rotation.x = up
            ? Math.max(0, Math.sin(k + i * Math.PI)) * 0.35 * Math.min(1, p.speed * 2)
            : 1.45),
      )
    }
  },
  seal: (r) => sealRig(r, false),
  monkSeal: (r) => sealRig(r, true),
  dolphin(r) {
    const f = new Forge(),
      coat = shade(0x4a6480, 0x8aa7bf, 0xf4f3ee, -0.12, 0.2)
    f.shape(
      loft(
        [
          [-0.5, 0.008, 0.008, 0.006, -0.018],
          [-0.49, 0.018, 0.013, 0.01, -0.018],
          [-0.42, 0.024, 0.017, 0.014, -0.016],
          [-0.385, 0.045, 0.045, 0.028, -0.008],
          [-0.32, 0.077, 0.082, 0.064],
          [-0.17, 0.104, 0.106, 0.11],
          [0, 0.103, 0.11, 0.108],
          [0.18, 0.066, 0.074, 0.068],
          [0.33, 0.026, 0.04, 0.034, 0.004],
          [0.44, 0.01, 0.017, 0.015, 0.006],
          [0.47, 0.004, 0.006, 0.006, 0.006],
        ],
        (s, u) => (Math.abs(s - 0.1 + u * 0.4) < 0.05 && u < 0.3 && u > 0.13 ? 0x33475c : coat(s)),
        56,
        26,
      ),
    )
    f.shape(
      fin(
        [
          [0, -0.07, 0.07, 0.026],
          [0.05, -0.03, 0.075, 0.018],
          [0.1, 0.03, 0.09, 0.01],
          [0.13, 0.085, 0.105, 0.003],
        ],
        0x4a6480,
      ),
      [0, 0.098, 0.03],
    )
    f.pair(
      () =>
        fin(
          [
            [0, -0.035, 0.035, 0.02],
            [0.07, -0.01, 0.045, 0.014],
            [0.14, 0.05, 0.07, 0.003],
          ],
          0x4a6480,
        ),
      [0.004, 0.006, 0.44],
      [0, 0, -Math.PI / 2],
    )
    f.eyes(0.067, -0.004, -0.335, 0.0125, 0x2b2320)
    f.shape(
      tube(
        [
          [0.026, -0.022, -0.47],
          [0.046, -0.024, -0.4],
          [0.07, -0.008, -0.352],
        ],
        0.0022,
        0.0018,
        0x33475c,
        5,
        8,
      ),
    )
    f.shape(
      tube(
        [
          [-0.026, -0.022, -0.47],
          [-0.046, -0.024, -0.4],
          [-0.07, -0.008, -0.352],
        ],
        0.0022,
        0.0018,
        0x33475c,
        5,
        8,
      ),
    )
    f.add('disc', 0x2f4154, [0, 0.078, -0.3], [0.018, 0.004, 0.012])
    r.mesh(r.tilt, f.build(), r.material({ wave: [-0.15, 1.6, 1], rough: 0.24 }))
    const jaw = r.joint(r.tilt, [0, -0.022, -0.38])
    r.mesh(
      jaw,
      new Forge()
        .shape(
          loft(
            [
              [-0.115, 0.008, 0.003, 0.006],
              [-0.09, 0.02, 0.004, 0.01],
              [-0.02, 0.026, 0.005, 0.014],
              [0.02, 0.036, 0.006, 0.022],
            ],
            0xf4f3ee,
            10,
            12,
          ),
        )
        .build(),
      r.material({ rough: 0.3 }),
    )
    const fins = flippers(
      r,
      [0.085, -0.045, -0.17],
      fin(
        [
          [0, -0.04, 0.045, 0.024],
          [0.07, -0.01, 0.055, 0.016],
          [0.15, 0.055, 0.08, 0.004],
        ],
        0x4a6480,
      ),
    )
    return (p) => {
      tail(r, p, 0.02, 0.085, 6)
      jaw.rotation.x = p.bite * 0.5 + Math.max(0, Math.sin(p.t * 0.9)) ** 12 * 0.15
      fins(p)
    }
  },
  shark(r) {
    const f = new Forge(),
      coat = (s: number, u: number) => {
        if (u > 0.235 && u < 0.33 && s < 0.45 && s > -0.35 && Math.sin(u * 340) > 0.62) return 0x26333d
        return s < -0.12 + Math.sin(u * 38) * 0.035 ? 0xf0f2f0 : blend(0x6f899c, 0x3d5265, (s + 0.1) * 1.1)
      }
    f.shape(
      loft(
        [
          [-0.5, 0.006, 0.005, 0.004, 0.02],
          [-0.485, 0.03, 0.02, 0.012, 0.02],
          [-0.44, 0.062, 0.042, 0.016, 0.018],
          [-0.38, 0.09, 0.07, 0.02, 0.012],
          [-0.3, 0.112, 0.094, 0.066, 0.004],
          [-0.17, 0.127, 0.12, 0.112],
          [-0.02, 0.122, 0.118, 0.106],
          [0.14, 0.086, 0.088, 0.078],
          [0.28, 0.044, 0.05, 0.042, 0.004],
          [0.37, 0.02, 0.028, 0.024, 0.008],
          [0.4, 0.008, 0.018, 0.016, 0.01],
        ],
        coat,
        84,
        28,
      ),
    )
    f.shape(
      fin(
        [
          [0, -0.08, 0.075, 0.032],
          [0.06, -0.03, 0.08, 0.022],
          [0.12, 0.035, 0.1, 0.012],
          [0.165, 0.1, 0.125, 0.003],
        ],
        0x3d5265,
      ),
      [0, 0.105, -0.04],
    )
    f.shape(
      fin(
        [
          [0, -0.025, 0.025, 0.012],
          [0.03, 0.005, 0.04, 0.006],
          [0.045, 0.03, 0.045, 0.002],
        ],
        0x3d5265,
      ),
      [0, 0.05, 0.245],
    )
    f.shape(
      fin(
        [
          [0, -0.025, 0.025, 0.012],
          [0.03, 0.005, 0.04, 0.006],
          [0.045, 0.03, 0.045, 0.002],
        ],
        0x8ea4b3,
      ),
      [0, -0.038, 0.26],
      [1, -1, 1],
    )
    f.shape(
      fin(
        [
          [-0.125, 0.095, 0.115, 0.002],
          [-0.06, 0.025, 0.075, 0.012],
          [0, -0.03, 0.03, 0.026],
          [0.09, 0.03, 0.08, 0.014],
          [0.19, 0.115, 0.135, 0.002],
        ],
        0x3d5265,
        18,
      ),
      [0, 0.012, 0.385],
    )
    f.pair(
      () =>
        fin(
          [
            [0, -0.03, 0.03, 0.014],
            [0.05, 0, 0.04, 0.008],
            [0.08, 0.03, 0.045, 0.002],
          ],
          0x8ea4b3,
        ),
      [0.045, -0.055, 0.13],
      [0, 0, -2.2],
    )
    f.eyes(0.086, 0.028, -0.395, 0.0135, 0x10141a)
    for (const s of [1, -1]) f.add('bead', 0x26333d, [s * 0.034, 0.008, -0.475], [0.01, 0.006, 0.012])
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 2.5
      f.add(
        'cone',
        0xfffdf4,
        [Math.sin(a) * 0.07, -0.012, -0.355 - Math.cos(a) * 0.068],
        [0.013, 0.026, 0.008],
        [Math.PI, 0, 0],
      )
    }
    r.mesh(r.tilt, f.build(), r.material({ wave: [-0.15, 1.6, 0], rough: 0.36 }))
    const jaw = r.joint(r.tilt, [0, -0.028, -0.31]),
      g = new Forge()
    g.shape(
      loft(
        [
          [-0.1, 0.018, 0.004, 0.014],
          [-0.075, 0.056, 0.006, 0.022],
          [-0.02, 0.082, 0.008, 0.036],
          [0.04, 0.095, 0.01, 0.045],
        ],
        (s) => (s > 0.3 ? 0xa3343c : 0xf0f2f0),
        14,
        18,
      ),
    )
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 2.4
      g.add(
        'cone',
        0xfffdf4,
        [Math.sin(a) * 0.063, 0.012, -0.022 - Math.cos(a) * 0.063],
        [0.011, 0.024, 0.007],
      )
    }
    r.mesh(jaw, g.build(), r.material({ rough: 0.4 }))
    const fins = flippers(
      r,
      [0.105, -0.05, -0.13],
      fin(
        [
          [0, -0.055, 0.05, 0.024],
          [0.09, -0.005, 0.06, 0.016],
          [0.19, 0.08, 0.105, 0.003],
        ],
        0x4a6072,
      ),
      0.22,
    )
    return (p) => {
      tail(r, p, 0.025, 0.09, 4.4)
      jaw.rotation.x = 0.06 + p.bite * 0.72 + Math.sin(p.t * 1.3) * 0.03
      fins(p)
    }
  },
  orca(r) {
    const f = new Forge(),
      coat = (s: number, u: number, a = 0) => {
        const side = Math.abs(Math.sin(a)),
          soft = (d: number) => clamp(0.5 - d * 9, 0, 1)
        // Eye patch, chin, belly and flank blaze. Each returns how far inside the shape a point lies.
        const eye = soft((((u - 0.225) / 0.05) ** 2 + ((s - 0.34) / 0.17) ** 2 - 1) * 0.12),
          chin = Math.min(soft((s + 0.3) * 0.5), soft((u - 0.36) * 1.4)),
          belly = Math.min(soft((s + 0.7) * 0.5), soft((u - 0.74) * 1.4)),
          flank = Math.min(
            soft((s - (u - 0.55) * 3.2 + 0.72) * 0.4),
            soft((u - 0.75) * 1.4),
            soft((0.54 - u) * 1.4),
            soft((0.25 - side) * 0.5),
          ),
          saddle = Math.min(soft((((u - 0.53) / 0.085) ** 2 + ((s - 0.86) / 0.13) ** 2 - 1) * 0.12), 0.13)
        const skinTone = blend(0x10141c, 0x232b38, (s + 1) * 0.5)
        return blend(skinTone, 0xffffff, Math.max(eye, chin, belly, flank, saddle))
      }
    f.shape(
      loft(
        [
          [-0.5, 0.01, 0.01, 0.008, -0.006],
          [-0.485, 0.042, 0.036, 0.024, -0.004],
          [-0.42, 0.078, 0.068, 0.046],
          [-0.32, 0.106, 0.103, 0.082],
          [-0.16, 0.133, 0.135, 0.128],
          [0, 0.132, 0.138, 0.13],
          [0.17, 0.09, 0.1, 0.09],
          [0.32, 0.036, 0.054, 0.046, 0.004],
          [0.43, 0.014, 0.022, 0.02, 0.006],
          [0.46, 0.005, 0.008, 0.008, 0.006],
        ],
        coat,
        150,
        64,
      ),
    )
    f.shape(
      fin(
        [
          [0, -0.07, 0.07, 0.034],
          [0.09, -0.035, 0.066, 0.026],
          [0.18, 0.01, 0.065, 0.015],
          [0.25, 0.05, 0.068, 0.003],
        ],
        0x10141c,
      ),
      [0, 0.125, -0.02],
    )
    f.pair(
      () =>
        fin(
          [
            [0, -0.045, 0.045, 0.024],
            [0.09, -0.01, 0.058, 0.016],
            [0.17, 0.06, 0.085, 0.003],
          ],
          (_, u) => (u < 0.1 ? 0x10141c : 0x171c26),
        ),
      [0.004, 0.006, 0.43],
      [0, 0, -Math.PI / 2],
    )
    f.eyes(0.094, 0.01, -0.365, 0.0085, 0x2b2320)
    r.mesh(r.tilt, f.build(), r.material({ wave: [-0.15, 1.6, 1], rough: 0.22 }))
    const jaw = r.joint(r.tilt, [0, -0.022, -0.34]),
      g = new Forge()
    g.shape(
      loft(
        [
          [-0.145, 0.014, 0.004, 0.012],
          [-0.11, 0.048, 0.006, 0.022],
          [-0.04, 0.074, 0.008, 0.036],
          [0.03, 0.09, 0.01, 0.05],
        ],
        (s) => (s > 0.3 ? 0xc4565e : 0xffffff),
        14,
        18,
      ),
    )
    for (const s of [1, -1])
      for (let i = 0; i < 7; i++)
        g.add('cone', 0xfffdf0, [s * (0.026 + i * 0.0068), 0.01, -0.128 + i * 0.018], [0.011, 0.022, 0.011])
    r.mesh(jaw, g.build(), r.material({ rough: 0.35 }))
    const fins = flippers(
      r,
      [0.105, -0.06, -0.16],
      fin(
        [
          [0, -0.045, 0.055, 0.03],
          [0.07, -0.06, 0.075, 0.024],
          [0.14, -0.03, 0.07, 0.014],
          [0.18, 0.015, 0.035, 0.003],
        ],
        0x10141c,
      ),
      0.3,
    )
    return (p) => {
      tail(r, p, 0.022, 0.075, 3.6)
      jaw.rotation.x = 0.02 + p.bite * 0.55
      fins(p)
    }
  },
  whaleShark(r) {
    const f = new Forge(),
      slate = 0x25475b,
      pearl = 0xd1e9dc
    // Staggered rows of pale spots and faint transverse bars on the back.
    const spotted = (s: number, u: number, a: number) => {
      if (s < -0.24) return pearl
      const row = (a * 24) / Math.PI,
        spot = (row - Math.round(row)) ** 2 + Math.sin(u * 17 * Math.PI + Math.round(row) * 1.57) ** 2 * 0.13
      if (spot < 0.041 && u < 0.88) return 0xd8f2eb
      const base = blend(0x578394, slate, s + 0.06)
      return Math.abs(Math.sin(u * 38)) < 0.18 ? blend(base, pearl, 0.23) : base
    }
    f.shape(
      loft(
        [
          [-0.5, 0.006, 0.002, 0.002],
          [-0.492, 0.064, 0.021, 0.006],
          [-0.462, 0.095, 0.042, 0.013],
          [-0.381, 0.111, 0.069, 0.033],
          [-0.268, 0.121, 0.093, 0.087],
          [-0.11, 0.116, 0.111, 0.107],
          [0.057, 0.097, 0.096, 0.081],
          [0.2, 0.063, 0.06, 0.055],
          [0.321, 0.028, 0.033, 0.022],
          [0.389, 0.019, 0.02, 0.019],
          [0.406, 0.003, 0.005, 0.004],
        ],
        spotted,
        102,
        64,
      ),
    )
    // Raised lateral ridges, five gill openings, a low secondary dorsal fin.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const z = -0.294 + i * 0.017
        f.shape(
          tube(
            [
              [side * 0.111, 0.039, z],
              [side * 0.121, 0.006, z - 0.008],
              [side * 0.11, -0.039, z],
            ],
            0.0035,
            0.002,
            0x163042,
            6,
            7,
          ),
        )
      }
      f.shape(
        tube(
          [
            [side * 0.084, 0.069, -0.174],
            [side * 0.076, 0.062, 0.058],
            [side * 0.044, 0.04, 0.198],
            [side * 0.019, 0.02, 0.336],
          ],
          0.006,
          0.002,
          0x87acb0,
          6,
          20,
        ),
      )
    }
    f.shape(
      fin(
        [
          [0, -0.085, 0.067, 0.035],
          [0.047, -0.046, 0.058, 0.023],
          [0.125, 0.035, 0.085, 0.01],
          [0.144, 0.078, 0.092, 0.003],
        ],
        spotted,
      ),
      [0, 0.079, 0.03],
    )
    f.shape(
      fin(
        [
          [0, -0.023, 0.026, 0.016],
          [0.041, 0.024, 0.035, 0.003],
        ],
        slate,
      ),
      [0, 0.035, 0.26],
    )
    f.shape(
      fin(
        [
          [-0.114, 0.086, 0.105, 0.004],
          [-0.055, 0.028, 0.072, 0.012],
          [0, -0.018, 0.048, 0.027],
          [0.083, 0.024, 0.076, 0.014],
          [0.165, 0.098, 0.116, 0.002],
        ],
        spotted,
        26,
        16,
      ),
      [0, 0.006, 0.38],
    )
    f.eyes(0.091, 0.009, -0.449, 0.009, 0x98a9ab)
    f.add('ball', 0x23303a, [0, -0.012, -0.481], [0.165, 0.016, 0.039])
    r.mesh(r.tilt, f.build(), r.material({ wave: [-0.15, 1.6, 0], rough: 0.43 }))
    const jaw = r.joint(r.tilt, [0, -0.016, -0.295]),
      lip = new Forge()
    lip.shape(
      loft(
        [
          [-0.201, 0.036, 0.003, 0.004],
          [-0.19, 0.079, 0.004, 0.016],
          [-0.14, 0.098, 0.003, 0.034],
          [-0.051, 0.111, 0.005, 0.055],
          [0.027, 0.1, 0.011, 0.066],
        ],
        (s) => (s > 0.31 ? 0x683f52 : pearl),
        27,
        24,
      ),
    )
    r.mesh(jaw, lip.build(), r.material({ rough: 0.56 }))
    const fins = flippers(
      r,
      [0.088, -0.044, -0.16],
      fin(
        [
          [0, -0.05, 0.072, 0.025],
          [0.105, -0.017, 0.091, 0.019],
          [0.195, 0.047, 0.104, 0.011],
          [0.246, 0.104, 0.125, 0.004],
        ],
        spotted,
        25,
        16,
      ),
      0.26,
    )
    return (p) => {
      tail(r, p, 0.042, 0.086, 2.7, 0.65)
      if (p.dash) r.bend.y = 0.21
      jaw.rotation.x += (-p.bite * 0.42 - jaw.rotation.x) * Math.min(1, p.dt * 5)
      fins(p)
    }
  },
  whale(r) {
    const f = new Forge(),
      coat = (s: number, u: number, a = 0) => {
        if (s < -0.2 && u < 0.56) return Math.sin(a * 46) > 0.1 ? 0xe6e9e6 : 0x8b99a4
        const spots = speck(u, a, 1.3) > 0.5 ? 0.35 : 0
        return blend(blend(0x5b7890, 0x2c4259, (s + 0.3) * 0.9), 0xa9c0cf, spots * 0.6)
      }
    f.shape(
      loft(
        [
          [-0.5, 0.01, 0.006, 0.006, -0.012],
          [-0.48, 0.045, 0.022, 0.012, -0.012],
          [-0.42, 0.078, 0.046, 0.016, -0.01],
          [-0.32, 0.105, 0.075, 0.03, -0.006],
          [-0.2, 0.128, 0.105, 0.11],
          [-0.04, 0.135, 0.12, 0.13],
          [0.13, 0.1, 0.1, 0.096],
          [0.29, 0.048, 0.06, 0.05, 0.004],
          [0.41, 0.018, 0.03, 0.026, 0.008],
          [0.45, 0.006, 0.01, 0.01, 0.008],
        ],
        coat,
        72,
        72,
      ),
    )
    f.shape(
      fin(
        [
          [0, -0.035, 0.04, 0.02],
          [0.03, 0, 0.045, 0.012],
          [0.05, 0.035, 0.055, 0.003],
        ],
        0x2c4259,
      ),
      [0, 0.095, 0.13],
    )
    f.pair(
      () =>
        fin(
          [
            [0, -0.045, 0.045, 0.022],
            [0.08, -0.02, 0.055, 0.016],
            [0.16, 0.03, 0.07, 0.008],
            [0.2, 0.075, 0.088, 0.002],
          ],
          0x2c4259,
        ),
      [0.003, 0.008, 0.42],
      [0, 0, -Math.PI / 2],
    )
    f.eyes(0.1, -0.012, -0.29, 0.0068, 0x2b2320)
    // Knobs along the snout.
    for (let i = 0; i < 9; i++)
      f.add(
        'bead',
        0x41596f,
        [Math.sin(i * 2.1) * 0.05, 0.02 + (i / 9) * 0.045, -0.46 + i * 0.022],
        [0.011, 0.011, 0.013],
      )
    f.add('ball', 0x33495f, [0, 0.082, -0.255], [0.03, 0.022, 0.045])
    r.mesh(r.tilt, f.build(), r.material({ wave: [-0.1, 1.7, 1], rough: 0.42 }))
    const jaw = r.joint(r.tilt, [0, -0.018, -0.23]),
      pouch = new Forge()
    pouch.shape(
      loft(
        [
          [-0.262, 0.02, 0.006, 0.012],
          [-0.22, 0.07, 0.01, 0.028],
          [-0.13, 0.1, 0.012, 0.06],
          [-0.03, 0.115, 0.014, 0.088],
          [0.05, 0.1, 0.014, 0.088],
        ],
        (s, _u, a) => (s > 0.2 ? 0x9d6a72 : Math.sin(a * 40) > 0.1 ? 0xe6e9e6 : 0x8b99a4),
        24,
        64,
      ),
    )
    r.mesh(jaw, pouch.build(), r.material({ rough: 0.5 }))
    const baleen = new Forge()
    for (let i = 0; i < 26; i++) {
      const s = i % 2 ? 1 : -1,
        v = Math.floor(i / 2) / 12
      baleen.add(
        'box',
        0xd8cfae,
        [s * (0.05 + v * 0.05), -0.03, -0.44 + v * 0.17],
        [0.003, 0.04, 0.012],
        [0, s * 0.3, s * 0.12],
      )
    }
    const comb = r.mesh(r.tilt, baleen.build(), r.material({ rough: 0.8 }))
    const fins = flippers(
      r,
      [0.115, -0.065, -0.13],
      fin(
        [
          [0, -0.035, 0.04, 0.026],
          [0.1, -0.03, 0.045, 0.02],
          [0.22, 0.01, 0.055, 0.012],
          [0.3, 0.05, 0.07, 0.003],
        ],
        (s, u) => (s > 0.6 || u > 0.8 ? 0xdfe6e8 : 0x3a5269),
      ),
      0.35,
    )
    let open = 0
    return (p) => {
      tail(r, p, 0.02, 0.05, 1.7, 0.5)
      if (p.dash) r.bend.y = 0.16
      open += (p.bite - open) * Math.min(1, p.dt * 3)
      jaw.rotation.x = open * 0.5
      jaw.scale.set(1 + open * 0.16, 1 + open * 0.5, 1)
      comb.visible = open > 0.05
      fins(p)
    }
  },
  gull(r) {
    const body = r.joint(r.tilt, [0, 0, 0]),
      f = new Forge()
    f.shape(
      loft(
        [
          [-0.4, 0.03, 0.03, 0.03, 0.05],
          [-0.36, 0.062, 0.064, 0.06, 0.052],
          [-0.3, 0.07, 0.072, 0.07, 0.046],
          [-0.21, 0.068, 0.07, 0.08, 0.02],
          [-0.06, 0.112, 0.1, 0.12, 0],
          [0.1, 0.105, 0.09, 0.11],
          [0.24, 0.06, 0.05, 0.05, 0.012],
          [0.33, 0.034, 0.02, 0.016, 0.02],
        ],
        (s, u) => (u > 0.36 && s > 0.35 ? 0xaab8c4 : 0xffffff),
        40,
        22,
      ),
    )
    f.shape(
      loft(
        [
          [-0.5, 0.005, 0.004, 0.014, 0.03],
          [-0.485, 0.012, 0.012, 0.018, 0.04],
          [-0.44, 0.016, 0.017, 0.016, 0.047],
          [-0.38, 0.024, 0.024, 0.02, 0.05],
        ],
        (s, u) => (s < -0.3 && u < 0.5 && u > 0.12 ? 0xe2452c : 0xffc83a),
        14,
        12,
      ),
    )
    f.shape(
      fin(
        [
          [-0.11, 0.1, 0.2, 0.003],
          [-0.05, 0.02, 0.21, 0.012],
          [0, -0.02, 0.2, 0.016],
          [0.05, 0.02, 0.21, 0.012],
          [0.11, 0.1, 0.2, 0.003],
        ],
        0xffffff,
      ),
      [0, 0.014, 0.28],
      [1, 1, 1],
      [0, 0, Math.PI / 2],
    )
    f.eyes(0.055, 0.078, -0.365, 0.0125, 0xffd95e)
    r.mesh(body, f.build(), r.material({ rough: 0.62 }))
    const wing = [1, -1].map((s) => {
      const a = r.joint(body, [s * 0.075, 0.055, -0.08]),
        b = r.joint(a, [s * 0.32, 0, 0])
      const plume = (u: number) => (u > 0.72 ? 0x20242c : 0xaab8c4)
      r.mesh(
        a,
        new Forge()
          .shape(
            fin(
              [
                [0, -0.1, 0.13, 0.03],
                [0.16, -0.13, 0.12, 0.026],
                [0.33, -0.12, 0.1, 0.018],
              ],
              (c) => (c < -0.55 ? 0xffffff : 0xaab8c4),
            ),
            [0, 0, 0],
            [1, 1, 1],
            [0, 0, (-s * Math.PI) / 2],
          )
          .build(),
        r.material({ side: T.DoubleSide, rough: 0.65 }),
      )
      r.mesh(
        b,
        new Forge()
          .shape(
            fin(
              [
                [-0.02, -0.12, 0.1, 0.018],
                [0.16, -0.08, 0.1, 0.014],
                [0.34, 0, 0.1, 0.008],
                [0.46, 0.09, 0.12, 0.002],
              ],
              (c, u) => (c < -0.7 && u < 0.7 ? 0xffffff : plume(u)),
            ),
            [0, 0, 0],
            [1, 1, 1],
            [0, 0, (-s * Math.PI) / 2],
          )
          .build(),
        r.material({ side: T.DoubleSide, rough: 0.65 }),
      )
      return { a, b, s }
    })
    const feet = [1, -1].map((s) => {
      const j = r.joint(body, [s * 0.045, -0.09, 0.06]),
        q = new Forge()
      q.add('pole', 0xffa62e, [0, -0.06, 0], [0.012, 0.13, 0.012])
      q.shape(
        fin(
          [
            [0, -0.012, 0.012, 0.01],
            [0.04, -0.03, 0.03, 0.008],
            [0.07, -0.035, 0.035, 0.004],
          ],
          0xffa62e,
        ),
        [0, -0.122, 0.015],
        [1, 1, 1],
        [-Math.PI / 2, 0, Math.PI / 2],
      )
      r.mesh(j, q.build(), r.material())
      return j
    })
    let k = 0,
      fold = 0
    return (p) => {
      const down = p.land || !p.air
      fold += ((down ? 1 : p.dash ? 0.55 : 0) - fold) * Math.min(1, p.dt * 8)
      const beat = p.climb < -0.25 && !p.run ? 0.12 : p.run ? 1 : 0.55
      k += p.dt * (p.run ? 13 : 7.5)
      for (const { a, b, s } of wing) {
        const w = Math.sin(k) * beat * (1 - fold)
        a.rotation.set(0, -s * fold * 1.35, s * (w * 0.75 + 0.1 * (1 - fold)))
        b.rotation.set(
          0,
          -s * fold * 0.5,
          s * (Math.sin(k - 0.9) * beat * 0.6 * (1 - fold) - 0.12 * (1 - fold)),
        )
        b.scale.setScalar(1 - fold * 0.25)
      }
      body.position.y = down
        ? (p.land ? 0.06 : 0.02) + Math.abs(Math.sin(p.t * 6)) * 0.012 * Math.min(1, p.speed)
        : -Math.cos(k) * 0.03 * beat
      feet.forEach(
        (j, i) =>
          (j.rotation.x = p.land ? Math.sin(p.t * 9 + i * Math.PI) * 0.6 * Math.min(1, p.speed) : 1.4),
      )
      body.rotation.x = p.bite * -0.3
    }
  },
}
function flippers(r: Rig, at: Vec, g: T.BufferGeometry, droop = 0.4) {
  const list = [1, -1].map((s) => {
    const j = r.joint(r.tilt, [at[0] * s, at[1], at[2]])
    r.mesh(
      j,
      new Forge().shape(g.clone(), [0, 0, 0], [1, 1, 1], [0, 0, (-s * Math.PI) / 2]).build(),
      r.material({ side: T.DoubleSide, rough: 0.4 }),
    )
    return { j, s }
  })
  g.dispose()
  return (p: Pose) => {
    for (const { j, s } of list) {
      j.rotation.z = -s * droop - p.turn * 0.3 + s * Math.sin(p.t * 1.4) * 0.06
      j.rotation.y = -s * (p.run ? 0.35 : 0.08)
      j.rotation.x = -p.climb * 0.3
    }
  }
}
export function beast(w: World, parent: Root, kind: Kind): Beast {
  const root = w.group(parent),
    tilt = w.group(root),
    bend = new T.Vector4(0, 0, 0, 0),
    coat = { value: new T.Vector4(0, 0, 0, 0) },
    ghost = { value: 0 },
    owned: { dispose: () => void }[] = [],
    list: T.MeshStandardMaterial[] = []
  let current = 0
  tilt.rotation.order = 'YXZ'
  const cache = new Map<string, T.MeshStandardMaterial>()
  const act = makers[kind]({
    w,
    tilt,
    bend,
    ghost,
    material: (o = {}) => {
      const key = JSON.stringify(o)
      let m = cache.get(key)
      if (!m || kind === 'octopus' || kind === 'ray') {
        m = skin({
          ...o,
          coat: kind === 'human' ? undefined : coat,
          bend: { value: bend },
          ghost: kind === 'octopus' ? ghost : undefined,
        })
        cache.set(key, m)
        owned.push(m)
        list.push(m)
      }
      return m
    },
    mesh: (p, g, m) => {
      const o = new T.Mesh(g, m)
      o.castShadow = o.receiveShadow = true
      // Bodies bend in the shader, so give the culling sphere some slack.
      g.computeBoundingSphere()
      g.boundingSphere!.radius *= 1.6
      p.add(o)
      owned.push(g)
      return o
    },
    joint: (p, at) => w.group(p, ...at),
  })
  return {
    root,
    tilt,
    paint(id) {
      if (current === id) return
      current = id
      if (id === paleSpots) coat.value.set(0, 0, 0, 4)
      else {
        const tint = id % pigments.length
        const color = new T.Color(tint ? pigments[tint][1] : '#000000')
        coat.value.set(color.r, color.g, color.b, Math.floor(id / pigments.length))
      }
    },
    act(p) {
      ghost.value = p.ghost
      for (const m of list) m.depthWrite = p.ghost < 0.5
      act(p)
    },
    dispose() {
      owned.forEach((o) => o.dispose())
      root.removeFromParent()
    },
  }
}
// Building a body takes a few milliseconds, so animals that leave the view wait here for the next one.
export class Zoo {
  private idle = new Map<Kind, Beast[]>()
  constructor(readonly w: World) {}
  take(kind: Kind) {
    const b = this.idle.get(kind)?.pop() ?? beast(this.w, this.w.scene, kind)
    b.root.visible = true
    return b
  }
  give(kind: Kind, b: Beast) {
    const list = this.idle.get(kind) ?? []
    if (list.length >= 5) return b.dispose()
    b.root.visible = false
    list.push(b)
    this.idle.set(kind, list)
  }
}
