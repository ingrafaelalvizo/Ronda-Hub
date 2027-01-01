// The two heavyweights on land: crocodile and polar bear. Each is one sculpted body that moves with bones.
// Every model has length 1, faces -z and is scaled by the caller. The ground is one girth below the middle.
import * as T from 'three'
import { clamp } from '../common/net'
import { Forge, tube, type Vec } from './forge'
import type { Maker, Pose } from './rig'
import { swim } from './rig'
import {
  ball,
  bar,
  carve,
  hull,
  join,
  melt,
  merge,
  nearest,
  rigid,
  sculpt,
  type Skin,
  type Solid,
} from './sculpt'
import { noise } from './world'

const tone = new T.Color()
const rgb = (hex: number): Vec => tone.setHex(hex).toArray() as Vec
const mix = (a: Vec, b: Vec, f: number): Vec => {
  const k = clamp(f, 0, 1)
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
}
const rise = (a: number, b: number, v: number) => {
  const f = clamp((v - a) / (b - a), 0, 1)
  return f * f * (3 - 2 * f)
}
const ease = (dt: number, k: number) => Math.min(1, dt * k)
const both = (make: (s: 1 | -1) => void) => {
  make(1)
  make(-1)
}
const mirrored =
  (s: Solid): Solid =>
  (x, y, z) =>
    s(Math.abs(x), y, z)
// Sculpting takes a moment, so every animal of a species shares the result.
const once = <V>(make: () => V) => {
  let v: V | undefined
  return () => (v ??= make())
}
// A curved tooth or claw: the base sits at `at`, the tip at `to`, bent towards `bow`.
const fang = (f: Forge, at: Vec, to: Vec, bow: Vec, r: number, color: number, tip: number, sides = 6) =>
  f.shape(
    tube(
      [at, [(at[0] + to[0]) / 2 + bow[0], (at[1] + to[1]) / 2 + bow[1], (at[2] + to[2]) / 2 + bow[2]], to],
      r,
      r * 0.12,
      (_, u) => (u > 0.45 ? tip : color),
      sides,
      4,
    ),
  )

// ---- Crocodile ----
const Croc = { body: 0, jaw: 1, legs: 2 } // three bones for each leg follow
const lip = (z: number) =>
  -0.006 + Math.sin((z + 0.5) * 62) * 0.0032 * rise(-0.5, -0.47, z) + rise(-0.36, -0.3, z) * 0.006
const gullet = -0.3 // where the jaws meet
const crocForm = hull(
  [
    [-0.5, 0.024, 0.01, 0.012],
    [-0.494, 0.036, 0.0165, 0.017],
    [-0.47, 0.0435, 0.021, 0.02],
    [-0.44, 0.0395, 0.0185, 0.022],
    [-0.4, 0.049, 0.0225, 0.028],
    [-0.36, 0.0635, 0.0305, 0.037],
    [-0.325, 0.0785, 0.0415, 0.046, 0.002],
    [-0.285, 0.088, 0.045, 0.056],
    [-0.245, 0.085, 0.046, 0.062, -0.002],
    [-0.2, 0.097, 0.056, 0.07],
    [-0.12, 0.119, 0.066, 0.079],
    [-0.02, 0.126, 0.071, 0.083],
    [0.06, 0.108, 0.067, 0.075],
    [0.13, 0.079, 0.061, 0.061],
    [0.22, 0.052, 0.053, 0.048],
    [0.32, 0.031, 0.045, 0.038],
    [0.42, 0.0155, 0.034, 0.027],
    [0.49, 0.006, 0.016, 0.012],
    [0.5, 0.002, 0.008, 0.006],
  ],
  2.35,
)
const crocJaw = hull(
  [
    [-0.493, 0.02, 0.03, 0.013, -0.004],
    [-0.482, 0.033, 0.03, 0.0215, -0.004],
    [-0.45, 0.0385, 0.03, 0.0245, -0.004],
    [-0.42, 0.0385, 0.03, 0.0255, -0.004],
    [-0.39, 0.0465, 0.03, 0.029, -0.004],
    [-0.35, 0.0615, 0.03, 0.038, -0.004],
    [-0.32, 0.0725, 0.032, 0.046, -0.002],
    [-0.285, 0.076, 0.032, 0.054],
    [-0.255, 0.058, 0.03, 0.044],
    [-0.245, 0.03, 0.015, 0.03],
  ],
  2.3,
)
// Shoulder, elbow, wrist and the tips of the toes, for the right side.
const crocLimbs = [
  {
    at: [
      [0.088, -0.012, -0.168],
      [0.15, -0.032, -0.142],
      [0.166, -0.096, -0.168],
    ] as Vec[],
    r: [0.032, 0.024, 0.0175, 0.016],
    toes: 5,
    long: 0.05,
  },
  {
    at: [
      [0.072, -0.012, 0.085],
      [0.15, -0.026, 0.052],
      [0.162, -0.094, 0.094],
    ] as Vec[],
    r: [0.04, 0.03, 0.02, 0.019],
    toes: 4,
    long: 0.068,
  },
]
const crocodileBody = once(() => {
  const limbs = crocLimbs.map(({ at: [a, b, c], r }) => ({
    upper: mirrored(bar(a, b, r[0], r[1])),
    lower: mirrored(
      join(
        0.02,
        bar(b, c, r[1] * 0.94, r[2]),
        ball([b[0] + 0.002, b[1] - 0.026, b[2] - 0.006], [r[1] * 0.8, 0.032, r[1]]),
      ),
    ),
    foot: mirrored(ball([c[0], c[1] - 0.008, c[2] - 0.014], [r[3] * 1.25, 0.0125, r[3] * 1.6])),
  }))
  const head = mirrored(
    join(
      0.018,
      crocForm,
      ball([0.046, 0.0395, -0.318], [0.02, 0.0155, 0.033]), // brow
      ball([0.064, 0.012, -0.275], [0.028, 0.03, 0.036]), // jaw muscle
      ball([0.0125, 0.0175, -0.474], [0.0105, 0.007, 0.0135]), // nostril
      bar([0.026, 0.0265, -0.355], [0.016, 0.0165, -0.435], 0.008, 0.005), // ridge along the snout
    ),
  )
  const trunk: Solid = (x, y, z) => {
    let d = head(x, y, z)
    for (const l of limbs)
      d = melt(d, melt(l.upper(x, y, z), melt(l.lower(x, y, z), l.foot(x, y, z), 0.014), 0.014), 0.03)
    // Loose folds of hide on the neck and behind the legs.
    if (z > -0.3 && z < 0.14) d += Math.sin(z * 210 + Math.sin(y * 50) * 1.4) * 0.0016 * rise(0.03, -0.02, y)
    return d
  }
  const upper: Solid = (x, y, z) => {
    const d = trunk(x, y, z)
    if (z > gullet + 0.02) return d
    // Cut the lower jaw away and hollow out the palate.
    const roof =
      lip(z) + 0.009 * rise(-0.49, -0.44, z) * Math.max(0, 1 - (x / (crocForm.at(z)[1] * 0.78 + 1e-4)) ** 2)
    return carve(d, Math.max(y - roof, z - gullet), 0.003)
  }
  const jaw: Solid = (x, y, z) => {
    const q = crocJaw.at(z),
      floorAt =
        lip(z) -
        0.0012 -
        (z < -0.31 ? 0.0105 * Math.max(0, 1 - (x / (q[1] * 0.76 + 1e-4)) ** 2) * rise(-0.485, -0.42, z) : 0)
    return Math.max(crocJaw(x, y, z), y - floorAt)
  }
  const night = rgb(0x23241a),
    moss = rgb(0x504d33),
    olive = rgb(0x7f774f),
    cream = rgb(0xd3c69a),
    clay = rgb(0x9a8c63),
    flesh = rgb(0xd9a184),
    raw = rgb(0x8f3f38),
    deep = rgb(0x1d0807)
  const hide = (p: Vec, n: Vec): Vec => {
    const [x, y, z] = p,
      spots = noise(z * 46 + 9, Math.atan2(x, y + 0.01) * 5 + 40),
      bands = rise(0.1, 0.75, Math.sin(z * 44 + noise(z * 12, x * 20) * 2.6)),
      up = rise(-0.5, 0.55, n[1])
    let c = mix(olive, moss, up * 0.9)
    c = mix(c, night, bands * 0.62 * rise(-0.55, 0.3, n[1]) + rise(0.55, 0.85, spots) * 0.5)
    c = mix(c, mix(cream, clay, spots * 0.9), rise(-0.34, -0.8, n[1]) * (Math.abs(x) > 0.135 ? 0.35 : 0.95))
    // The sides of the snout and the lips are paler and stained.
    if (z < -0.3 && y < 0.012) c = mix(c, clay, 0.45 * rise(0.012, -0.004, y))
    return c
  }
  const inMouth = (p: Vec, top: boolean) => {
    if (p[2] > (top ? gullet + 0.004 : -0.25) || p[2] < -0.487) return
    const gum = Math.abs(p[0]) / (crocForm.at(p[2])[1] + 1e-4)
    if (gum > 0.93) return
    // A cut surface lies inside the uncut body.
    if ((top ? trunk(...p) : crocJaw(...p)) < -0.0022)
      return mix(mix(flesh, raw, rise(0.55, 0.95, gum) * 0.55), deep, rise(-0.37, -0.305, p[2]) * 0.92)
  }
  const size = (axis: number, v: number) =>
    axis === 2 ? (v < -0.27 ? 0.0052 : v < 0.14 ? 0.0078 : 0.0105) : axis === 0 ? 0.0064 : 0.0058
  // Bones of the legs, shared out by distance.
  const bones: [number, Solid][] = [[Croc.body, join(0.01, crocForm)]]
  limbs.forEach((l, i) =>
    both((s) => {
      const b = Croc.legs + (i * 2 + (s > 0 ? 0 : 1)) * 3,
        on =
          (q: Solid): Solid =>
          (x, y, z) =>
            x * s < 0 ? 9 : q(x, y, z)
      bones.push([b, on(l.upper)], [b + 1, on(l.lower)], [b + 2, on(l.foot)])
    }),
  )
  const body = sculpt(
      upper,
      { x: [-0.225, 0.225], y: [-0.13, 0.095], z: [-0.515, 0.515], size },
      (p, n) => inMouth(p, true) ?? hide(p, n),
      nearest(0.03, bones),
    ),
    under = sculpt(
      mirrored(jaw),
      { x: [-0.08, 0.08], y: [-0.07, 0.03], z: [-0.5, -0.235], size: (a) => (a === 2 ? 0.006 : 0.0052) },
      (p, n) => inMouth(p, false) ?? hide(p, n),
      () => [[Croc.jaw, 1]],
    )
  const f = new Forge(),
    j = new Forge(),
    ivory = 0xe9dfbd,
    amber = 0xb99a5c
  // Uneven teeth: the upper ones overlap the lower jaw and the fourth lower pair is a tusk.
  const grow = (top: boolean) => {
    const n = top ? 17 : 15
    for (let i = 0; i < n; i++)
      both((s) => {
        const u = (i + (top ? 0.25 : 0.75)) / n,
          z = -0.492 + u * 0.172,
          w = (top ? crocForm : crocJaw).at(z)[1],
          wild = noise(i * 7.3 + (top ? 0 : 50), s * 9 + 20),
          big = top
            ? 0.55 + 0.75 * Math.abs(Math.sin(i * 1.05 + 0.5)) + (i === 3 || i === 9 ? 0.5 : 0)
            : i === 3
              ? 1.75
              : 0.5 + 0.6 * Math.abs(Math.cos(i * 1.1)),
          l = 0.0145 * big * (0.8 + wild * 0.4) * (1 - u * 0.25),
          x = s * (w * (top ? 0.97 : 0.95) + (top ? 0.0005 : 0)),
          y = lip(z) + (top ? 0.003 : -0.004),
          lean = (wild - 0.5) * 0.006
        fang(
          top ? f : j,
          [x, y, z],
          [x + s * (top ? 0.003 : 0.0035), y + (top ? -l - 0.003 : l + 0.004), z + lean + 0.001],
          [s * 0.0022, 0, -0.001],
          0.0021 + big * 0.0013,
          amber,
          ivory,
        )
      })
  }
  grow(true)
  grow(false)
  // Tongue, flat and fused to the floor.
  j.add('ball', 0xc98a74, [0, -0.017, -0.368], [0.05, 0.012, 0.13])
  both((s) => {
    // Eyes under heavy brows, with a slit pupil and a dark socket.
    f.add('ball', 0x0c0d08, [s * 0.055, 0.038, -0.325], [0.026, 0.024, 0.029])
    const eye = new T.SphereGeometry(0.5, 16, 12),
      n = eye.getAttribute('position').count,
      paint = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) paint.set([1.75, 1.2, 0.16], i * 3)
    eye.setAttribute('color', new T.BufferAttribute(paint, 3))
    f.shape(eye, [s * 0.0592, 0.0395, -0.3285], [0.0225, 0.0195, 0.0225])
    f.add('ball', 0x020202, [s * 0.0655, 0.0398, -0.3328], [0.012, 0.0172, 0.0046], [0, -s * 0.55, 0])
      .add('bead', 0xffffff, [s * 0.0688, 0.0447, -0.3345], [0.0034, 0.0034, 0.0034])
      .add('ball', 0x3d3c28, [s * 0.056, 0.0495, -0.3245], [0.031, 0.011, 0.038], [0.12, -s * 0.1, -s * 0.32])
      .add('ball', 0x46432c, [s * 0.058, 0.0295, -0.326], [0.025, 0.007, 0.031], [0, 0, s * 0.2])
      .add('ball', 0x080805, [s * 0.0135, 0.0245, -0.479], [0.0085, 0.005, 0.0105], [0, s * 0.5, -s * 0.4])
  })
  // Keeled bone plates. Two rows of saws on the tail join into one tall comb.
  const plate = (
    x: number,
    z: number,
    high: number,
    long: number,
    wide: number,
    lean: number,
    color: number,
  ) => {
    const g = new T.ConeGeometry(0.5, 1, 5, 2),
      p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const v = p.getY(i) + 0.5
      p.setXYZ(i, p.getX(i) * (1 - v * 0.4), v, p.getZ(i) * (1 - v * 0.1) + v * v * 0.55)
    }
    g.computeVertexNormals()
    const q = crocForm.at(z),
      u = Math.min(0.98, Math.abs(x) / q[1]),
      y = q[4] + q[2] * (1 - u ** 2.35) ** (1 / 2.35)
    f.shape(g, [x, y - 0.0035, z], [wide, high, long], [0, 0, lean], (s) =>
      mixHex(color, 0x85805a, clamp(s - 0.55, 0, 1)),
    )
  }
  for (let i = 0; i < 15; i++) {
    const z = -0.222 + i * 0.0232,
      w = crocForm.at(z)[1],
      tall = 0.011 + 0.004 * Math.sin(i * 2.1)
    for (const [k, c] of [0.15, 0.42, 0.68].entries())
      both((s) =>
        plate(
          s * w * c,
          z + (k % 2) * 0.009,
          tall * (1 - k * 0.16),
          0.026,
          0.0165,
          -s * c * 0.75,
          (i + k) % 2 ? 0x33321f : 0x403e28,
        ),
      )
  }
  // A cluster of large shields on the nape.
  for (const [x, z, k] of [
    [0.016, -0.258, 1.2],
    [0.041, -0.252, 1],
    [0.019, -0.236, 1.1],
  ] as const)
    both((s) => plate(s * x, z, 0.014 * k, 0.026, 0.02, -s * x * 9, 0x35341f))
  for (let i = 0; i < 21; i++) {
    const z = 0.13 + i * 0.0176,
      u = i / 20,
      split = 1 - rise(0.45, 0.62, u)
    for (const s of split > 0.05 ? [1, -1] : [0])
      plate(
        s * crocForm.at(z)[1] * 0.62 * split,
        z,
        0.018 + 0.027 * Math.sin(Math.PI * Math.min(1, 0.16 + u * 0.92)),
        0.034,
        0.013,
        -s * 0.34 * split,
        i % 2 ? 0x2b2a1a : 0x383622,
      )
  }
  // Toes with claws, webbed at the back.
  const paws: T.BufferGeometry[] = []
  crocLimbs.forEach(({ at, toes, long }, i) =>
    both((s) => {
      const t = new Forge(),
        [x, y, z] = at[2]
      for (let k = 0; k < toes; k++) {
        const a = (k / (toes - 1) - 0.42) * (i ? 1.15 : 1.7) * s,
          l = long * (1 - Math.abs(k / (toes - 1) - 0.45) * 0.45),
          px = s * x + Math.sin(a) * l,
          pz = z - 0.014 - Math.cos(a) * l
        t.shape(
          tube(
            [
              [s * x, y - 0.006, z - 0.012],
              [(s * x + px) / 2, y - 0.0045, (z - 0.014 + pz) / 2],
              [px, y - 0.0125, pz],
            ],
            0.0098,
            0.0058,
            (_, u) => (Math.floor(u * 7) % 2 ? 0x45422c : 0x555138),
            7,
            6,
          ),
        )
        fang(
          t,
          [px, y - 0.012, pz],
          [px + Math.sin(a) * 0.017, y - 0.0185, pz - Math.cos(a) * 0.017],
          [0, 0.003, 0],
          0.0046,
          0x1a1712,
          0x4a4234,
        )
      }
      paws.push(rigid(t.build(), Croc.legs + (i * 2 + (s > 0 ? 0 : 1)) * 3 + 2))
    }),
  )
  // Skin that stretches across the corners of the open mouth.
  const fold = new Forge()
  both((s) => {
    const g = new T.PlaneGeometry(1, 1, 4, 6),
      p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5,
        v = p.getY(i) + 0.5,
        z = gullet - 0.032 + u * 0.034
      p.setXYZ(
        i,
        s * crocForm.at(z)[1] * (0.84 - Math.sin(v * Math.PI) * 0.12),
        lip(z) + 0.004 - v * 0.012,
        z,
      )
    }
    g.computeVertexNormals()
    fold.shape(g, undefined, undefined, undefined, 0xa9695a)
    fold.shape(
      g.clone().deleteAttribute('sway').scale(0.99, 1, 1),
      undefined,
      [-1, 1, 1],
      undefined,
      0xa9695a,
    )
  })
  return merge(
    body,
    under,
    rigid(f.build(), Croc.body),
    rigid(j.build(), Croc.jaw),
    rigid(fold.build(), ([, y, z]) => {
      const v = clamp((lip(z) + 0.004 - y) / 0.012, 0, 1)
      return [
        [Croc.body, 1 - v],
        [Croc.jaw, v],
      ] as Skin
    }),
    ...paws,
  )
})
const mixHex = (a: number, b: number, f: number) => new T.Color(a).lerp(new T.Color(b), f).getHex()

// ---- Polar bear ----
const Bear = { torso: 0, neck: 1, head: 2, jaw: 3, belly: 4, rump: 5, legs: 6 }
const bearLimbs = [
  {
    at: [
      [0.092, 0.03, -0.125],
      [0.1, -0.088, -0.108],
      [0.1, -0.205, -0.122],
    ] as Vec[],
  },
  {
    at: [
      [0.094, 0.03, 0.235],
      [0.108, -0.092, 0.2],
      [0.104, -0.2, 0.262],
    ] as Vec[],
  },
]
const neckAt: Vec = [0, 0.085, -0.2]
const headAt: Vec = [0, 0.104, -0.322]
const biteAt: Vec = [0, 0.074, -0.378]
const smile = (z: number) => 0.0735 - rise(-0.43, -0.385, z) * 0.006 // height of the lips
const bearBody = once(() => {
  const [front, back] = bearLimbs
  const torso = join(
      0.09,
      ball([0, 0.058, 0.225], [0.155, 0.154, 0.172]),
      ball([0, -0.006, 0.07], [0.168, 0.158, 0.215]),
      ball([0, 0.026, -0.085], [0.138, 0.15, 0.152]),
      ball([0, 0.088, -0.095], [0.084, 0.07, 0.11]),
      ball([0, 0.085, 0.07], [0.1, 0.082, 0.16]),
      bar([0, 0.1, 0.375], [0, 0.066, 0.41], 0.026, 0.018),
    ),
    neck = join(
      0.05,
      bar([0, 0.058, -0.17], [0, 0.098, -0.305], 0.102, 0.063),
      bar([0, 0.018, -0.17], [0, 0.072, -0.3], 0.078, 0.046),
    ),
    skull = mirrored(
      join(
        0.03,
        ball([0, 0.118, -0.342], [0.064, 0.056, 0.07]),
        ball([0.034, 0.092, -0.345], [0.036, 0.04, 0.05]), // cheek
        ball([0, 0.118, -0.385], [0.042, 0.032, 0.044]),
        bar([0, 0.1, -0.392], [0, 0.0935, -0.474], 0.035, 0.0225),
        ball([0.011, 0.081, -0.462], [0.016, 0.014, 0.022]), // upper lip
        ball([0.026, 0.127, -0.379], [0.014, 0.01, 0.02]), // brow
      ),
    ),
    ears = mirrored(ball([0.053, 0.166, -0.322], [0.02, 0.0225, 0.0115])),
    legs = [front, back].map(({ at: [a, b, c] }, i) => ({
      upper: mirrored(
        i
          ? join(0.03, bar(a, b, 0.112, 0.07), ball([0.092, 0.035, 0.24], [0.07, 0.1, 0.1]))
          : bar(a, b, 0.08, 0.06),
      ),
      lower: mirrored(i ? bar(b, c, 0.066, 0.046) : bar(b, c, 0.058, 0.049)),
      foot: mirrored(
        ball([c[0], -0.224, c[2] - (i ? 0.032 : 0.022)], i ? [0.05, 0.028, 0.072] : [0.053, 0.029, 0.062]),
      ),
    })),
    chin = mirrored(
      join(
        0.018,
        bar([0, 0.072, -0.35], [0, 0.071, -0.463], 0.033, 0.0172),
        ball([0.02, 0.07, -0.365], [0.022, 0.024, 0.034]),
      ),
    )
  const whole: Solid = (x, y, z) => {
    let d = melt(torso(x, y, z), neck(x, y, z), 0.07)
    d = melt(d, skull(x, y, z), 0.045)
    d = melt(d, ears(x, y, z), 0.012)
    // Blend the legs in only on their own side, so the gap between them stays open.
    for (const l of legs) {
      const leg = melt(l.upper(x, y, z), melt(l.lower(x, y, z), l.foot(x, y, z), 0.026), 0.03)
      d = melt(d, leg, 0.05)
    }
    // Rolls of fat on the flanks, elbows and neck.
    return d + Math.sin(z * 46 + y * 30 + Math.abs(x) * 20) * 0.0024 * rise(-0.3, -0.2, z)
  }
  const mouthCut = -0.386
  const upper: Solid = (x, y, z) => {
    const d = whole(x, y, z)
    if (z > mouthCut + 0.015) return d
    const roof = smile(z) + 0.007 * Math.max(0, 1 - (x / 0.02) ** 2)
    return carve(d, Math.max(y - roof, z - mouthCut), 0.003)
  }
  const jaw: Solid = (x, y, z) =>
    Math.max(
      chin(x, y, z),
      y - (smile(z) - 0.001 - (z < -0.39 ? 0.009 * Math.max(0, 1 - (x / 0.018) ** 2) : 0)),
    )
  const white = rgb(0xf4eedf),
    cream = rgb(0xe6d5ac),
    dirty = rgb(0xb9a277),
    dark = rgb(0x191615),
    gum = rgb(0x8c5256),
    throat = rgb(0x1c090a),
    grey = rgb(0x8d8271)
  const fur = (p: Vec, n: Vec): Vec => {
    const [x, y, z] = p,
      m = noise(z * 17 + 30, y * 15 + x * 11 + 30)
    let c = mix(white, cream, 0.25 + m * 0.5 + rise(0.3, -0.7, n[1]) * 0.35)
    c = mix(c, dirty, rise(-0.13, -0.235, y) * 0.55 + rise(0.62, 0.95, m) * 0.25)
    // Nose leather, lips, eye rims and a greyer muzzle.
    c = mix(c, grey, rise(-0.4, -0.465, z) * 0.45)
    const nose = Math.hypot(x / 0.021, (y - 0.108) / 0.014, (z + 0.494) / 0.016)
    if (z < -0.47) c = mix(dark, c, rise(0.95, 1.2, nose))
    if (z < mouthCut + 0.004 && Math.abs(y - smile(z)) < 0.006)
      c = mix(dark, c, rise(0.0022, 0.0055, Math.abs(y - smile(z))))
    const eye = Math.hypot(y - 0.1235, z + 0.4) + (Math.abs(x) < 0.02 ? 1 : 0)
    c = mix(dark, c, rise(0.0085, 0.0165, eye))
    const ear = Math.hypot((Math.abs(x) - 0.053) / 0.013, (y - 0.168) / 0.015, (z + 0.334) / 0.008)
    c = mix(rgb(0x4d4239), c, rise(0.7, 1.25, ear))
    if (y < -0.243) c = mix(c, dark, 0.8 * rise(0.55, 0.9, -n[1]))
    return c
  }
  const inMouth = (p: Vec, top: boolean) => {
    if (p[2] > (top ? mouthCut + 0.004 : -0.33)) return
    if ((top ? whole(...p) : chin(...p)) < -0.0018)
      return mix(mix(gum, dark, rise(0.016, 0.026, Math.abs(p[0]))), throat, rise(-0.43, -0.39, p[2]))
  }
  // Length of the coat: shaggy on belly and legs, short on the face, none on leather.
  const coat = (p: Vec, n: Vec) => {
    const [x, y, z] = p
    if (inMouth(p, true) || (n[1] < -0.6 && y < -0.24)) return 0
    const face = rise(-0.3, -0.4, z),
      bare =
        rise(-0.455, -0.475, z) +
        (1 - rise(0.012, 0.022, Math.hypot(y - 0.1235, z + 0.4) + (Math.abs(x) < 0.02 ? 1 : 0))) +
        (z < mouthCut + 0.01 ? 1 - rise(0.002, 0.011, Math.abs(y - smile(z))) : 0)
    return (
      0.0195 *
      (1 - face * 0.8) *
      (1 + 0.55 * rise(0.05, -0.12, y)) *
      (1 - rise(-0.19, -0.235, y) * 0.45) *
      (1 - clamp(bare, 0, 1))
    )
  }
  const size = (axis: number, v: number) =>
    axis === 2
      ? v < -0.31
        ? 0.0068
        : 0.0175
      : axis === 0
        ? Math.abs(v) < 0.068
          ? 0.0078
          : 0.0145
        : v > 0.065 && v < 0.185
          ? 0.0078
          : 0.0145
  const bones: [number, Solid][] = [
    [Bear.torso, torso],
    [Bear.neck, neck],
    [Bear.head, join(0.01, skull, ears)],
  ]
  legs.forEach((l, i) =>
    both((s) => {
      const b = Bear.legs + (i * 2 + (s > 0 ? 0 : 1)) * 3,
        on =
          (q: Solid): Solid =>
          (x, y, z) =>
            x * s < 0 ? 9 : q(x, y, z)
      bones.push([b, on(l.upper)], [b + 1, on(l.lower)], [b + 2, on(l.foot)])
    }),
  )
  const weigh = nearest(0.055, bones)
  const body = sculpt(
      upper,
      { x: [-0.235, 0.235], y: [-0.272, 0.262], z: [-0.515, 0.45], size },
      (p, n) => inMouth(p, true) ?? fur(p, n),
      (p) => {
        // Belly and rump hang on loose springs of their own.
        const s = weigh(p),
          own = s.find((q) => q[0] === Bear.torso)?.[1] ?? 0,
          sum = s.reduce((a, q) => a + q[1], 0) || 1,
          low = clamp(1 - Math.hypot(p[0] / 0.2, (p[1] + 0.07) / 0.14, (p[2] - 0.05) / 0.2), 0, 1) * 1.5,
          hind = clamp(1 - Math.hypot(p[0] / 0.24, (p[1] - 0.12) / 0.17, (p[2] - 0.27) / 0.2), 0, 1) * 1.3,
          k = (own / sum) * 0.8
        return [
          ...s.map(
            ([b, w]) =>
              [b, (w / sum) * (b === Bear.torso ? 1 - clamp(low + hind, 0, 1) * 0.8 : 1)] as [number, number],
          ),
          [Bear.belly, clamp(low, 0, 1) * k],
          [Bear.rump, clamp(hind, 0, 1) * k],
        ] as Skin
      },
      { name: 'fur', value: coat },
    ),
    under = sculpt(
      jaw,
      { x: [-0.05, 0.05], y: [0.03, 0.09], z: [-0.48, -0.31], size: () => 0.0056 },
      (p, n) => inMouth(p, false) ?? fur(p, n),
      () => [[Bear.jaw, 1]],
      { name: 'fur', value: (p, n) => (inMouth(p, false) ? 0 : 0.0035 * rise(-0.455, -0.43, p[2])) },
    )
  // The eyes sit in the skin, wherever the brow and cheek ended up.
  let ex = 0.07
  while (ex > 0.02 && upper(ex, 0.1235, -0.4) > -0.004) ex -= 0.0005
  const f = new Forge(),
    j = new Forge(),
    ivory = 0xf3ead0,
    root = 0xcdb788
  both((s) => {
    f.add('ball', 0x0d0a09, [s * ex, 0.1235, -0.4], [0.0185, 0.0165, 0.0185])
      .add('ball', 0x2b1a10, [s * (ex + 0.0032), 0.1237, -0.4022], [0.0135, 0.0125, 0.0135])
      .add('bead', 0xffffff, [s * (ex + 0.0078), 0.1272, -0.4062], [0.0036, 0.0036, 0.0036])
      .add('ball', 0x020202, [s * 0.0088, 0.105, -0.4992], [0.0075, 0.0055, 0.0055], [0, s * 0.5, 0])
    fang(
      f,
      [s * 0.013, 0.0765, -0.464],
      [s * 0.0135, 0.0555, -0.4655],
      [s * 0.001, 0, -0.003],
      0.0042,
      root,
      ivory,
      8,
    )
    fang(
      j,
      [s * 0.0105, 0.0655, -0.458],
      [s * 0.0115, 0.0845, -0.4605],
      [s * 0.001, 0, -0.003],
      0.0037,
      root,
      ivory,
      8,
    )
    for (let i = 0; i < 3; i++) {
      fang(
        f,
        [s * (0.003 + i * 0.004), 0.0765, -0.475 + i * 0.002],
        [s * (0.003 + i * 0.004), 0.069, -0.475 + i * 0.002],
        [0, 0, -0.001],
        0.0022,
        root,
        ivory,
      )
      fang(
        j,
        [s * (0.0025 + i * 0.0035), 0.068, -0.4665],
        [s * (0.0025 + i * 0.0035), 0.0745, -0.4675],
        [0, 0, -0.001],
        0.002,
        root,
        ivory,
      )
    }
    for (let i = 0; i < 4; i++) {
      const z = -0.452 + i * 0.015
      f.add('cone', ivory, [s * (0.0155 + i * 0.0022), 0.0725, z], [0.0062, 0.011, 0.0115], [Math.PI, 0, 0])
      j.add('cone', ivory, [s * (0.0125 + i * 0.0024), 0.0695, z + 0.005], [0.0058, 0.01, 0.011])
    }
  })
  f.add('ball', 0x151213, [0, 0.1065, -0.4925], [0.036, 0.021, 0.0165], [0.35, 0, 0]).add(
    'ball',
    0x151213,
    [0, 0.0985, -0.4945],
    [0.019, 0.02, 0.012],
  )
  j.add('ball', 0x7f5a72, [0, 0.0655, -0.428], [0.025, 0.0085, 0.066])
  const paws: T.BufferGeometry[] = []
  bearLimbs.forEach(({ at }, i) =>
    both((s) => {
      const t = new Forge(),
        z = at[2][2] - (i ? 0.092 : 0.073)
      for (let k = 0; k < 5; k++) {
        const a = (k - 2) * 0.0185,
          d = Math.abs(k - 2) * 0.006
        fang(
          t,
          [s * at[2][0] + a, -0.224, z + d + 0.004],
          [s * at[2][0] + a * 1.12, -0.2435, z + d - 0.022],
          [0, 0.006, -0.004],
          0.0058,
          0x2c2622,
          0x12100f,
        )
      }
      paws.push(rigid(t.build(), Bear.legs + (i * 2 + (s > 0 ? 0 : 1)) * 3 + 2))
    }),
  )
  return merge(body, under, rigid(f.build(), Bear.head), rigid(j.build(), Bear.jaw), ...paws)
})
// The furry triangles again, once for each layer of the coat.
const shells = new Map<number, T.BufferGeometry>()
function furred(layers: number) {
  let g = shells.get(layers)
  if (g) return g
  const base = bearBody(),
    fur = base.getAttribute('fur'),
    old = base.index!.array,
    n = fur.count,
    keep: number[] = []
  for (let i = 0; i < old.length; i += 3)
    if (fur.getX(old[i]) + fur.getX(old[i + 1]) + fur.getX(old[i + 2]) > 0.004)
      keep.push(old[i], old[i + 1], old[i + 2])
  g = new T.BufferGeometry()
  for (const name of Object.keys(base.attributes)) {
    const a = base.getAttribute(name) as T.BufferAttribute,
      list = new (a.array.constructor as Float32ArrayConstructor)(a.array.length * layers)
    for (let k = 0; k < layers; k++) list.set(a.array as Float32Array, k * a.array.length)
    g.setAttribute(name, new T.BufferAttribute(list, a.itemSize))
  }
  const shell = new Float32Array(n * layers),
    index = new Uint32Array(keep.length * layers)
  for (let k = 0; k < layers; k++) {
    shell.fill((k + 1) / layers, k * n, (k + 1) * n)
    for (let i = 0; i < keep.length; i++) index[k * keep.length + i] = keep[i] + k * n
  }
  g.setAttribute('shell', new T.BufferAttribute(shell, 1))
  g.setIndex(new T.BufferAttribute(index, 1))
  shells.set(layers, g)
  return g
}
const coatLayers = { low: 0, medium: 6, high: 8, ultra: 12 }

export const brutes: Record<'bear' | 'crocodile', Maker> = {
  crocodile(r) {
    r.wave = { k: 4.8, a: 0.004, b: -0.05, c: 0.2 }
    const geometry = crocodileBody()
    r.bone(r.tilt, [0, 0, 0])
    const jaw = r.bone(r.tilt, [0, -0.004, gullet + 0.008])
    const legs = crocLimbs.flatMap(({ at: [a, b, c] }, i) =>
      [1, -1].map((s) => {
        const side = ([x, y, z]: Vec): Vec => [x * s, y, z],
          hip = r.bone(r.tilt, side(a)),
          knee = r.bone(hip, side(b)),
          foot = r.bone(knee, side(c))
        return { hip, knee, foot, s, back: i, phase: (i ? 0.35 : 0) + (s > 0 === !i ? 0 : Math.PI) }
      }),
    )
    r.skinned(geometry, r.material({ rough: 0.5, detail: 'armor', skinned: true, wave: r.wave }))
    let k = 0,
      up = 0,
      wade = 0
    return (p: Pose) => {
      swim(r, p, 6, p.rest ? 0.05 : 0.22, 0.6)
      // Ashore the whole head rears up, which leaves room for the jaw to drop.
      if (p.land) r.flex.head.x += (0.1 + p.bite * 0.62 - r.flex.head.x) * ease(p.dt, 16)
      const go = p.land ? Math.min(1, p.speed * 2.2) : 0
      k += p.dt * (p.land ? 2.4 + p.speed * 8 : 1.6)
      // High walk: the belly clears the ground while it moves and rests on it when it stops.
      up += (go - up) * ease(p.dt, 5)
      wade += ((p.land ? 1 : 0) - wade) * ease(p.dt, 6)
      const sink = (1 - up) * 0.024
      r.tilt.position.y = -wade * sink + Math.sin(k * 2) * 0.004 * go
      const breath = Math.sin(p.t * 1.3) * 0.003 * (1 - go)
      for (const { hip, knee, foot, s, back, phase } of legs) {
        const f = Math.sin(k + phase),
          lift = Math.max(0, Math.cos(k + phase)) * go,
          squat = (1 - up) * 0.3
        // On land the legs swing like oars with the foot flat. In water they fold back along the body.
        hip.rotation.y = wade * (s * f * (back ? 0.42 : 0.5) * go) - (1 - wade) * s * (back ? 1.15 : 1.3)
        hip.rotation.z =
          wade * s * (squat + lift * 0.34 - 0.06 * up) +
          (1 - wade) * -s * (0.22 + Math.sin(p.t * 1.5 + phase) * 0.06)
        hip.rotation.x = 0
        knee.rotation.z = wade * -s * (squat * 1.15 - lift * 0.3) + (1 - wade) * s * 1.05
        knee.rotation.x = wade * -lift * 0.35
        foot.rotation.x = wade * (lift * 0.75 - f * 0.12 * go) + (1 - wade) * 0.9
        foot.rotation.z = wade * s * (squat * 0.1)
        foot.rotation.y = wade * -s * f * 0.3 * go
      }
      jaw.rotation.x = -(
        0.012 +
        p.bite * 0.66 +
        Math.max(0, breath) +
        (p.land && go < 0.1 && !p.bite ? rise(0.55, 0.9, Math.sin(p.t * 0.21)) * 0.34 : 0)
      )
    }
  },
  bear(r) {
    const torso = r.bone(r.tilt, [0, 0, 0]),
      neck = r.bone(torso, neckAt),
      head = r.bone(neck, headAt),
      jaw = r.bone(head, biteAt),
      belly = r.bone(torso, [0, -0.05, 0.06]),
      rump = r.bone(torso, [0, 0.1, 0.27])
    const legs = bearLimbs.flatMap(({ at: [a, b, c] }, i) =>
      [1, -1].map((s) => {
        const side = ([x, y, z]: Vec): Vec => [x * s, y, z],
          hip = r.bone(torso, side(a)),
          knee = r.bone(hip, side(b)),
          foot = r.bone(knee, side(c))
        return { hip, knee, foot, s }
      }),
    )
    const look = { rough: 0.92, detail: 'fur', skinned: true } as const
    r.skinned(bearBody(), r.material(look))
    const layers = coatLayers[r.w.pipe.tier],
      coat = layers ? r.skinned(furred(layers), r.material({ ...look, shells: true })) : undefined
    if (coat) coat.castShadow = false
    const at = new T.Vector3(),
      bellyHome = belly.position.clone(),
      rumpHome = rump.position.clone()
    // Fat follows the skeleton late and keeps swinging after a step.
    const spring = [
      { y: 0, v: 0, x: 0, u: 0, home: bellyHome, o: belly, stiff: 120, gain: 1 },
      { y: 0, v: 0, x: 0, u: 0, home: rumpHome, o: rump, stiff: 190, gain: 0.7 },
    ]
    let k = 0,
      last = 0,
      sway = 0
    return (p) => {
      const go = Math.min(1, p.speed * 1.4),
        gallop = p.land && p.run && p.speed > 1.4
      k += p.dt * (p.land ? 2 + p.speed * (gallop ? 4.6 : 5) : 3.6 + p.speed * 1.5)
      if (p.land) {
        torso.position.y =
          (gallop ? Math.abs(Math.sin(k)) * 0.04 : Math.sin(k * 2) * 0.007) * go +
          (p.rest ? -0.1 : 0) +
          Math.sin(p.t * 1.5) * 0.0022 * (1 - go)
        torso.rotation.set(
          gallop ? Math.sin(k) * 0.1 * go : 0,
          gallop ? 0 : Math.sin(k) * 0.035 * go,
          Math.sin(k) * 0.055 * go,
        )
        legs.forEach(({ hip, knee, foot }, i) => {
          // Left and right together in a gallop, a rolling four beat walk otherwise.
          const back = i > 1,
            f = gallop ? k + (back ? 2.2 : 0) + (i % 2) * 0.35 : k + (i % 2 ? Math.PI : 0) + (back ? 1.9 : 0),
            s = Math.sin(f),
            lift = Math.max(0, Math.cos(f)) * go
          if (p.rest) {
            hip.rotation.x = back ? 0.75 : 0.92
            knee.rotation.x = back ? -1.35 : 0.1
            foot.rotation.x = back ? 0.6 : -1
          } else {
            hip.rotation.x = s * (gallop ? 0.7 : 0.42) * go + lift * (back ? 0.1 : 0.16)
            knee.rotation.x = lift * (back ? 0.75 : -0.85) * (gallop ? 1.1 : 0.8)
            foot.rotation.x = -(hip.rotation.x + knee.rotation.x) * 0.75 - lift * 0.45
          }
        })
      } else {
        // Dog paddle: the front paws pull, the hind legs trail as a rudder.
        torso.position.y = Math.sin(k * 0.5) * 0.008
        torso.rotation.set(0.05, 0, -p.turn * 0.25)
        legs.forEach(({ hip, knee, foot }, i) => {
          const a = k + (i % 2) * Math.PI,
            s = Math.sin(a)
          hip.rotation.x = i > 1 ? -0.95 + s * 0.14 : 0.15 + s * 0.85
          knee.rotation.x = i > 1 ? -0.25 : 0.35 + Math.max(0, Math.cos(a)) * 0.7
          foot.rotation.x = i > 1 ? -0.5 : -0.35
        })
      }
      const push = clamp((torso.position.y - last) / Math.max(p.dt, 0.004), -1, 1)
      last = torso.position.y
      for (const q of spring) {
        const d = Math.min(p.dt, 0.033)
        q.v += (-q.y * q.stiff - q.v * 9 - push * 11 * q.gain) * d
        q.y = clamp(q.y + q.v * d, -0.03, 0.03)
        q.u += ((Math.sin(k) * 0.016 * go - q.x) * q.stiff - q.u * 8) * d
        q.x = clamp(q.x + q.u * d, -0.03, 0.03)
        q.o.position.set(q.home.x + q.x * q.gain, q.home.y + q.y, q.home.z)
        q.o.scale.set(1 - q.y * 2.2, 1 + q.y * 2.2, 1)
      }
      const idle = p.land && go < 0.1
      const nod =
        (p.land ? (idle ? -0.1 + Math.sin(p.t * 0.7) * 0.1 : -0.16 + Math.sin(k * 2) * 0.05) : 0.26) +
        p.bite * 0.2
      neck.rotation.x += (nod - neck.rotation.x) * ease(p.dt, 7)
      sway +=
        (-p.turn * 0.32 + (idle ? Math.sin(p.t * 0.5) * 0.3 : Math.sin(k) * 0.05 * go) - sway) * ease(p.dt, 4)
      neck.rotation.y = sway
      head.rotation.set((p.land ? (idle ? 0.06 : 0.1) : -0.12) + p.bite * 0.22, sway * 0.7, 0)
      jaw.rotation.x = -(Math.max(0, Math.sin(p.t * 2.2) - 0.6) * 0.05 + p.bite * 0.62)
      if (coat) {
        const near = at.setFromMatrixPosition(r.tilt.matrixWorld).distanceTo(r.w.camera.position)
        coat.visible = near < 24 * Math.max(0.4, r.tilt.getWorldScale(at).x / 3)
      }
    }
  },
}
