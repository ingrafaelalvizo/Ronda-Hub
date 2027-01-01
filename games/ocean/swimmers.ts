// Fish, sharks, seals and whales. Every model has length 1, faces -z and is scaled by the caller.
import * as T from 'three'
import { clamp } from '../common/net'
import { Form, type Coat, type Mouth } from './anatomy'
import type { Kind } from './data'
import { blend, fin, Forge, tube, type Vec } from './forge'
import { flippers, mouthed, shade, speck, swim, type Maker, type Rig } from './rig'

const both = (make: (s: 1 | -1) => void) => {
  make(1)
  make(-1)
}
const soft = (d: number) => clamp(0.5 - d, 0, 1)
// A thin dark line that follows the skin on both sides: gill covers, slits and creases.
const crease = (f: Forge, form: Form, path: [number, number][], color: number, r = 0.0026, r1 = r * 0.6, lift = 1.003) =>
  both((s) => f.shape(tube(form.trace(path, lift).map(([x, y, z]) => [x * s, y, z] as Vec), r, r1, color, 5, path.length * 3)))
const nostrils = (f: Forge, form: Form, z: number, a: number, r: number, color: number) =>
  both((s) => {
    const [x, y] = form.point(z, a)
    f.add('bead', color, [x * s, y, z], [r, r * 0.7, r * 1.2])
  })
// Eyes sit in a shallow dark socket on the skin itself.
const eyes = (f: Forge, form: Form, z: number, a: number, r: number, iris: number, lid = 0x14181f) => {
  const [x, y] = form.point(z, a)
  both((s) => f.add('ball', lid, [x * 0.965 * s, y, z], [r * 1.1, r * 2.5, r * 2.6]))
  f.eyes(x * 0.985, y, z, r, iris)
}
const forked = (span: number, sweep: number, root: number, thick: number, lower = 1) => [
  [-span * lower, sweep + 0.018, sweep + 0.034, 0.002],
  [-span * 0.55 * lower, sweep * 0.5, sweep * 0.5 + root * 0.75, thick * 0.55],
  [0, -root * 0.55, root * 0.6, thick],
  [span * 0.55, sweep * 0.5, sweep * 0.5 + root * 0.75, thick * 0.55],
  [span, sweep + 0.018, sweep + 0.034, 0.002],
]

function sealRig(r: Rig, monk: boolean): ReturnType<Maker> {
  const finColor = monk ? 0x8b7966 : 0x5d6873
  const coat: Coat = (s, v, a) => {
    if (monk) return blend(shade(0x6c5b4b, 0xa68f74, 0xf7e7ca, 0.02, 0.32)(s), 0x5d4c3e, speck(v, a, 0.9) > 0.5 && s > 0 ? 0.3 : 0)
    const base = shade(0x4d5762, 0x87939f, 0xe3e6e3, -0.12, 0.3)(s),
      spots = speck(v, a, 1.7)
    return v > 0.1 && s < 0.7 && spots > 0.3 ? blend(base, 0x333c45, clamp((spots - 0.3) * 5, 0, 0.75)) : base
  }
  r.wave = { k: 4.6, a: 0.014, b: -0.05, c: 0.125 }
  const form = new Form(
    monk
      ? [
          [-0.5, 0.002, 0.004, 0.004, -0.006],
          [-0.492, 0.03, 0.028, 0.022, -0.004],
          [-0.462, 0.05, 0.042, 0.038, 0],
          [-0.415, 0.071, 0.072, 0.056, 0.004],
          [-0.35, 0.084, 0.09, 0.076, 0.004],
          [-0.26, 0.088, 0.086, 0.09],
          [-0.1, 0.124, 0.112, 0.122],
          [0.07, 0.128, 0.116, 0.124],
          [0.24, 0.083, 0.078, 0.08],
          [0.36, 0.041, 0.038, 0.038],
          [0.42, 0.014, 0.018, 0.018],
        ]
      : [
          // A leopard seal is long, with a heavy reptilian head on a slim neck.
          [-0.5, 0.002, 0.003, 0.003, -0.004],
          [-0.493, 0.026, 0.02, 0.018, -0.003],
          [-0.455, 0.045, 0.034, 0.033, 0],
          [-0.4, 0.062, 0.05, 0.05, 0.002],
          [-0.335, 0.073, 0.063, 0.064, 0.002],
          [-0.25, 0.068, 0.064, 0.07, -0.002],
          [-0.1, 0.108, 0.1, 0.108],
          [0.07, 0.116, 0.106, 0.112],
          [0.24, 0.076, 0.071, 0.072],
          [0.37, 0.036, 0.034, 0.033],
          [0.42, 0.012, 0.015, 0.015],
        ],
  )
  const jaw = mouthed(
    r,
    form,
    coat,
    {
      from: -0.499,
      to: monk ? -0.415 : -0.375,
      lip: -0.3,
      front: -0.35,
      flesh: 0xc2777b,
      low: 0.4,
      teeth: monk ? { n: 14, size: [0.006, 0.012, 0.006] } : { n: 20, size: [0.009, 0.022, 0.008], lower: 0.9 },
    },
    { rough: 0.3, detail: 'hide' },
    {
      rows: 62,
      sides: 28,
      open: monk ? 0.62 : 0.86,
      extra(f) {
        eyes(f, form, monk ? -0.428 : -0.425, 1.02, monk ? 0.0145 : 0.0105, 0x2c1d15, monk ? 0x4a3a2e : 0x2b333b)
        f.add('ball', 0x1b1f24, [0, form.point(-0.494, 0.4)[1] - 0.004, -0.494], [0.034, 0.02, 0.018])
        both((s) => {
          for (let i = 0; i < 5; i++) {
            const [x, y, z] = form.point(-0.47 + (i % 2) * 0.012, 1.75 + i * 0.05)
            f.shape(tube([[x * s, y, z], [x * s + s * 0.034, y - 0.008 - i * 0.004, z + 0.012]], 0.0012, 0.0005, 0xf0efe8, 4, 2))
          }
        })
        f.pair(
          () =>
            fin(
              [
                [0, -0.03, 0.038, 0.026],
                [0.07, -0.012, 0.055, 0.018],
                [0.13, 0.03, 0.088, 0.01],
                [0.17, 0.076, 0.1, 0.003],
              ],
              (s, u) => blend(finColor, 0x39424b, u * 0.7 + (Math.sin(s * 14) > 0.3 ? 0.2 : 0)),
            ),
          [0.016, 0, 0.385],
          [1.3, 0, -0.35],
        )
      },
    },
  )
  const fins = [1, -1].map((s) => {
    const j = r.joint(r.hold([s * (monk ? 0.1 : 0.088), -0.045, -0.13]), [0, 0, 0])
    r.mesh(
      j,
      new Forge()
        .shape(
          fin(
            [
              [0, -0.045, 0.05, 0.03],
              [0.09, -0.032, 0.07, 0.022],
              [0.18, 0.02, 0.088, 0.012],
              [0.23, 0.068, 0.09, 0.003],
            ],
            (c, u) => blend(finColor, 0x3a434c, u * 0.6 + (Math.sin(c * 13) > 0.5 ? 0.15 : 0)),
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
    swim(r, p, 7, 0.28, 0.6)
    k += p.dt * (p.land ? 5 + p.speed * 3 : 2.2 + p.speed)
    jaw(p)
    const hump = p.land ? Math.sin(k) * Math.min(1, p.speed) : 0
    r.tilt.scale.y = 1 + hump * 0.08
    r.tilt.scale.z = 1 - hump * 0.05
    fins.forEach((j, i) => {
      const s = i ? -1 : 1
      j.rotation.y = -s * (p.run || p.dash ? 1.05 : 0.55) + s * hump * 0.3
      j.rotation.z = -s * (p.land ? 0.15 : 0.35 + Math.sin(k + i) * 0.14) - p.turn * 0.35
      j.rotation.x = p.land ? 0 : -p.climb * 0.3
    })
  }
}
type Swimmer = 'fish' | 'tang' | 'tuna' | 'lionfish' | 'shark' | 'whaleShark' | 'orca' | 'dolphin' | 'whale' | 'seal' | 'monkSeal'
export const swimmers: Record<Swimmer & Kind, Maker> = {
  fish(r) {
    const dark = 0x24161b
    const form = new Form([
      [-0.5, 0.002, 0.004, 0.004, -0.018],
      [-0.49, 0.022, 0.024, 0.022, -0.018],
      [-0.452, 0.046, 0.066, 0.05, -0.01],
      [-0.37, 0.078, 0.124, 0.108, -0.002],
      [-0.25, 0.1, 0.172, 0.164],
      [-0.1, 0.102, 0.19, 0.188],
      [0.06, 0.08, 0.163, 0.16],
      [0.2, 0.046, 0.1, 0.096],
      [0.29, 0.024, 0.064, 0.062],
      [0.34, 0.012, 0.058, 0.057],
    ])
    const coat: Coat = (s, v) => {
      // Three white bands with dark borders. The first one bows around the gill cover.
      const bands = [
          [0.205 - 0.03 * s * s, 0.026],
          [0.47 + 0.04 * Math.max(0, 1 - s * s) - 0.03, 0.034 + 0.016 * (1 - s * s)],
          [0.8, 0.02],
        ],
        d = Math.min(...bands.map(([at, half]) => Math.abs(v - at) - half))
      const base = blend(blend(0xffb85a, 0xff8a2e, s + 1), 0xd94f16, Math.max(0, s) * 0.85)
      const soft = (at: number) => clamp((d - at) / 0.011 + 0.5, 0, 1)
      return blend(blend(0xfffaf0, dark, soft(0)), base, soft(0.016))
    }
    r.wave = { k: 5.4, a: 0.02, b: -0.1, c: 0.2 }
    const trim = (s: number, u: number) =>
      u > 0.84 || s < -0.84 ? dark : blend(0xff8a2c, 0xffc070, clamp(u * 0.7 + Math.sin(s * 22 + u * 3) * 0.22, 0, 1))
    const jaw = mouthed(
      r,
      form,
      coat,
      { from: -0.499, to: -0.445, lip: -0.2, front: -0.15, flesh: 0xe38d6c, high: 0.35 },
      { rough: 0.32, detail: 'scales' },
      {
        rows: 190,
        sides: 42,
        open: 0.95,
        rest: 0.16,
        extra(f) {
          eyes(f, form, -0.408, 0.98, 0.0225, 0xffb13c, 0x3a1d12)
          crease(f, form, [[-0.33, 0.75], [-0.295, 1.15], [-0.283, 1.6], [-0.3, 2.1], [-0.35, 2.55]], 0x9c3b12, 0.0035)
          nostrils(f, form, -0.462, 0.75, 0.007, dark)
          f.shape(fin([[0, -0.2, 0.16, 0.03], [0.05, -0.16, 0.2, 0.02], [0.062, -0.1, 0.215, 0.014], [0.1, 0.02, 0.22, 0.01], [0.135, 0.12, 0.2, 0.004]], trim), [0, 0.15, -0.04])
          f.shape(fin([[0, -0.06, 0.1, 0.024], [0.05, -0.01, 0.14, 0.014], [0.105, 0.07, 0.13, 0.004]], trim), [0, -0.135, 0.06], [1, -1, 1])
          f.shape(
            fin([[-0.125, 0.07, 0.155, 0.003], [-0.085, 0.03, 0.172, 0.012], [0, -0.035, 0.145, 0.02], [0.085, 0.03, 0.172, 0.012], [0.125, 0.07, 0.155, 0.003]], (s, u) =>
              s < -0.8 || u < 0.06 || u > 0.94 ? dark : blend(0xffc070, 0xff8a2c, 0.5 + 0.5 * Math.sin(u * 40)),
            ),
            [0, 0, 0.33],
          )
          both((s) => f.shape(fin([[0, -0.03, 0.03, 0.014], [0.07, 0, 0.045, 0.01], [0.13, 0.05, 0.07, 0.003]], trim), [s * 0.03, -0.15, -0.15], [1, -1, 1], [-0.25, 0, s * 0.3]))
        },
      },
    )
    const fins = flippers(r, [0.093, -0.035, -0.205], fin([[0, -0.045, 0.04, 0.018], [0.075, -0.03, 0.085, 0.012], [0.14, 0.015, 0.1, 0.003]], trim), 0.5, 0.42)
    return (p) => {
      swim(r, p, 12, 0.3, 0.55)
      jaw(p)
      fins(p)
    }
  },
  tang(r) {
    const ink = 0x0d1b45,
      blue = 0x1470ea,
      gold = 0xffcc26
    const form = new Form([
      [-0.5, 0.002, 0.003, 0.003, -0.022],
      [-0.49, 0.016, 0.018, 0.016, -0.022],
      [-0.46, 0.03, 0.045, 0.034, -0.016],
      [-0.4, 0.056, 0.11, 0.082, -0.006],
      [-0.3, 0.08, 0.182, 0.152],
      [-0.15, 0.094, 0.232, 0.21],
      [0.02, 0.088, 0.212, 0.196],
      [0.17, 0.056, 0.13, 0.122],
      [0.28, 0.024, 0.053, 0.054],
      [0.345, 0.013, 0.034, 0.033],
    ])
    const coat: Coat = (s, v) => {
      // A palette of dark blue over the back, with a light eye in it, joined to the tail.
      const curl = ((v - 0.56) / 0.27) ** 2 + ((s - 0.5) / 0.52) ** 2,
        eye = ((v - 0.55 - s * 0.05) / 0.13) ** 2 + ((s - 0.45) / 0.2) ** 2,
        dark = Math.max(soft((curl - 1) * 5) * soft((1 - eye) * 3), soft((0.9 - s) * 14), v > 0.7 ? soft((Math.abs(s) - 0.95) * 4) * soft((0.74 - v) * 30) : 0)
      const skin = v > 0.77 ? blend(blue, gold, (v - 0.77) * 14) : blend(0x36c8ff, blue, s + 0.72)
      return blend(skin, ink, dark)
    }
    r.wave = { k: 5.2, a: 0.014, b: -0.1, c: 0.195 }
    const jaw = mouthed(
      r,
      form,
      coat,
      { from: -0.499, to: -0.467, lip: -0.1, front: -0.1, flesh: 0x6b8fc4, tongue: false },
      { rough: 0.3, detail: 'scales' },
      {
        rows: 110,
        sides: 48,
        open: 0.9,
        rest: 0.2,
        extra(f) {
          eyes(f, form, -0.383, 0.72, 0.0185, 0xd8a23c, 0x0c1a3c)
          crease(f, form, [[-0.325, 0.85], [-0.3, 1.2], [-0.29, 1.65], [-0.315, 2.2]], 0x0d2c74, 0.003)
          f.shape(
            fin([[-0.155, 0.13, 0.162, 0.002], [-0.085, 0.03, 0.14, 0.011], [0, -0.045, 0.125, 0.019], [0.085, 0.03, 0.14, 0.011], [0.155, 0.13, 0.162, 0.002]], (s, u) =>
              u < 0.1 || u > 0.9 ? ink : blend(gold, 0xffe27a, 0.5 + 0.5 * Math.sin(u * 44)),
            ),
            [0, 0, 0.335],
          )
          for (const sign of [-1, 1])
            f.shape(
              fin([[0, -0.25, 0.2, 0.024], [0.06, -0.21, 0.225, 0.017], [0.1, -0.1, 0.235, 0.01], [0.128, 0.09, 0.215, 0.003]], (s, u) => (u > 0.8 ? ink : blend(blue, 0x0f4fb8, 0.5 + 0.5 * Math.sin(s * 30 + u * 4)))),
              [0, sign * 0.145, -0.05],
              [1, sign, 1],
            )
          // The blade that gives surgeonfish their name.
          both((s) => f.add('cone', 0xffe89a, [s * 0.022, 0, 0.29], [0.014, 0.05, 0.012], [-1.3, 0, 0]))
        },
      },
    )
    const fins = flippers(r, [0.08, -0.03, -0.22], fin([[0, -0.036, 0.02, 0.012], [0.08, -0.005, 0.075, 0.007], [0.13, 0.055, 0.1, 0.003]], (_, u) => (u > 0.55 ? gold : blue)), 0.5, 0.5)
    return (p) => {
      swim(r, p, 12, 0.24, 0.6)
      jaw(p)
      fins(p)
    }
  },
  tuna(r) {
    const gold = 0xf7c231,
      back = 0x12344f
    const form = new Form([
      [-0.5, 0.002, 0.003, 0.003, -0.006],
      [-0.48, 0.022, 0.023, 0.023, -0.005],
      [-0.42, 0.052, 0.06, 0.058, -0.002],
      [-0.32, 0.087, 0.104, 0.1],
      [-0.17, 0.106, 0.13, 0.126],
      [0, 0.096, 0.118, 0.112],
      [0.15, 0.062, 0.078, 0.073],
      [0.27, 0.027, 0.034, 0.032],
      [0.345, 0.014, 0.014, 0.014],
      [0.375, 0.006, 0.011, 0.011],
    ])
    const coat: Coat = (s, v) => {
      if (s < -0.15 && v > 0.3 && Math.sin(v * 120 + s * 6) > 0.86) return 0xc3dbe4
      if (Math.abs(s - 0.2) < 0.055 && v > 0.22 && v < 0.82) return blend(gold, 0x6fb4cf, 0.25)
      return shade(back, 0x5f9cb8, 0xe9f4f8, 0.05, 0.3)(s)
    }
    r.wave = { k: 4.3, a: 0.008, b: -0.085, c: 0.185 }
    const jaw = mouthed(
      r,
      form,
      coat,
      { from: -0.499, to: -0.415, lip: -0.32, front: -0.1, flesh: 0xb98a8c, teeth: { n: 22, size: [0.004, 0.006, 0.004] } },
      { rough: 0.2, metal: 0.25, detail: 'scales' },
      {
        rows: 58,
        sides: 26,
        open: 0.72,
        rest: 0.1,
        extra(f) {
          eyes(f, form, -0.402, 1.2, 0.0165, 0xe8d59a, 0x1a3a50)
          crease(f, form, [[-0.345, 0.75], [-0.3, 1.15], [-0.285, 1.65], [-0.305, 2.15], [-0.36, 2.6]], 0x2b5a75, 0.003)
          f.shape(fin(forked(0.19, 0.135, 0.056, 0.022), (s) => blend(back, gold, s * 0.35), 20), [0, 0, 0.365])
          f.shape(fin([[0, -0.09, 0.075, 0.018], [0.05, -0.055, 0.05, 0.012], [0.1, -0.01, 0.022, 0.003]], back), [0, 0.118, -0.14])
          for (const s of [-1, 1]) {
            f.shape(fin([[0, -0.05, 0.03, 0.018], [0.08, 0.012, 0.038, 0.007], [0.17, 0.12, 0.13, 0.002]], gold), [0, s * 0.095, 0.055], [1, s, 1])
            for (let i = 0; i < 7; i++) {
              const z = 0.125 + i * 0.03,
                y = form.point(z, s > 0 ? 0 : Math.PI)[1]
              f.shape(fin([[0, 0, 0.022, 0.008], [0.022, 0.016, 0.03, 0.001]], gold, 4, 4), [0, y * 0.97, z], [1, s, 1])
            }
            // Keels beside the tail stalk.
            f.shape(fin([[0, -0.045, 0.045, 0.01], [0.014, 0, 0.03, 0.002]], back, 5, 6), [s * 0.012, 0, 0.345], [1, 1, 1], [0, 0, (-s * Math.PI) / 2])
          }
        },
      },
    )
    const fins = flippers(r, [0.094, -0.01, -0.245], fin([[0, -0.018, 0.034, 0.016], [0.07, 0.03, 0.07, 0.01], [0.17, 0.16, 0.172, 0.002]], back), 0.28, 0.03)
    return (p) => {
      swim(r, p, 11, 0.42, 0.2)
      jaw(p)
      fins(p)
    }
  },
  lionfish(r) {
    const red = 0x8e2b28,
      ivory = 0xffe9cb
    const form = new Form([
      [-0.5, 0.002, 0.004, 0.004, -0.035],
      [-0.485, 0.042, 0.03, 0.032, -0.036],
      [-0.44, 0.072, 0.074, 0.06, -0.025],
      [-0.36, 0.1, 0.136, 0.104, -0.008],
      [-0.24, 0.12, 0.166, 0.14],
      [-0.08, 0.112, 0.16, 0.136],
      [0.08, 0.08, 0.118, 0.1],
      [0.21, 0.046, 0.07, 0.06],
      [0.3, 0.022, 0.048, 0.042],
    ])
    const bands: Coat = (s, v) => {
      const w = Math.sin(v * 62 + s * 2.2 + Math.sin(v * 21) * 1.2)
      const pale = blend(ivory, 0xffc9a0, 0.3 - s * 0.3),
        ruddy = blend(red, 0xc9583a, Math.sin(v * 33) * 0.4 + 0.3),
        soft = (at: number) => clamp((w - at) / 0.3 + 0.5, 0, 1)
      return blend(blend(ruddy, 0x3f1213, soft(0.12)), pale, soft(0.38))
    }
    const rays = (s: number, u: number) => (Math.sin(u * 36 + Math.abs(s) * 1.5) > 0.2 ? ivory : blend(red, 0x5b1718, u))
    r.wave = { k: 4.6, a: 0.008, b: -0.05, c: 0.13 }
    const jaw = mouthed(
      r,
      form,
      bands,
      { from: -0.499, to: -0.415, lip: -0.35, front: 0, flesh: 0xc98a7c, high: 0.4, teeth: { n: 24, size: [0.004, 0.006, 0.004] } },
      { rough: 0.42, detail: 'scales' },
      {
        rows: 130,
        sides: 40,
        open: 0.95,
        rest: 0.12,
        extra(f) {
          eyes(f, form, -0.395, 0.85, 0.0185, 0xe0813c, 0x4a1716)
          f.shape(
            fin([[-0.12, 0.08, 0.15, 0.003], [-0.075, 0.01, 0.18, 0.011], [0, -0.045, 0.185, 0.018], [0.075, 0.01, 0.18, 0.011], [0.12, 0.08, 0.15, 0.003]], (s, u) =>
              Math.sin(s * 9) > 0.35 ? ivory : Math.sin(u * 50) > 0.4 ? 0xd98b66 : 0xf3cfae,
            ),
            [0, 0, 0.3],
          )
          for (let i = 0; i < 13; i++) {
            const z = -0.29 + i * 0.041,
              base = form.point(z, 0)[1] * 0.92,
              tip = base + 0.25 - Math.abs(i - 5) * 0.018
            f.shape(tube([[0, base, z], [0, (base + tip) / 2, z + 0.03], [0, tip, z + 0.1]], 0.0085, 0.0015, (s, u) => (Math.sin(u * 30) > 0 ? ivory : red), 5, 14))
            // Ragged skin behind each spine.
            f.shape(fin([[0, -0.006, 0.034, 0.006], [(tip - base) * 0.5, 0.022, 0.056, 0.004], [(tip - base) * 0.82, 0.068, 0.084, 0.001]], rays, 7, 5), [0, base, z + 0.004])
          }
          f.shape(fin([[0, -0.05, 0.1, 0.018], [0.07, 0, 0.14, 0.01], [0.12, 0.07, 0.15, 0.003]], rays), [0, -0.085, 0.14], [1, -1, 1])
          // Tassels over the eyes and around the mouth.
          both((s) => {
            const [x, y, z] = form.point(-0.4, 0.55)
            f.shape(tube([[x * s, y, z], [x * s * 1.3, y + 0.05, z - 0.02], [x * s * 1.7, y + 0.085, z]], 0.006, 0.002, (_, u) => (Math.sin(u * 22) > 0 ? ivory : red), 5, 8))
            for (let i = 0; i < 3; i++) {
              const q = form.point(-0.47 + i * 0.025, 2.1)
              f.shape(tube([[q[0] * s, q[1], q[2]], [q[0] * s * 1.25, q[1] - 0.03, q[2] - 0.01]], 0.004, 0.0015, red, 4, 4))
            }
          })
        },
      },
    )
    const fan = [0, 1, 2, 3, 4, 5, 6].map((i) => {
      const a = -0.35 + i * 0.27,
        l = 0.34 - Math.abs(i - 2.2) * 0.022
      return { a, l }
    })
    const wings = [1, -1].map((s) => {
      const j = r.joint(r.hold([s * 0.1, -0.03, -0.2]), [0, 0, 0]),
        f = new Forge()
      for (const { a, l } of fan) {
        const end: Vec = [s * Math.cos(a) * l * 0.92, -0.02 - a * 0.05, Math.sin(a) * l + 0.06]
        f.shape(tube([[0, 0, 0], [end[0] * 0.55, end[1] + 0.02, end[2] * 0.45], end], 0.008, 0.0016, (_, u) => (Math.sin(u * 26 + 1) > 0 ? ivory : red), 5, 14))
      }
      f.shape(
        fin([[0, -0.05, 0.07, 0.012], [0.09, -0.05, 0.15, 0.007], [0.17, -0.02, 0.215, 0.004], [0.23, 0.07, 0.24, 0.001]], rays, 22, 16),
        [0, 0, 0.012],
        [1, 1, 1],
        [0, 0, (-s * Math.PI) / 2],
      )
      r.mesh(j, f.build(), r.material({ side: T.DoubleSide, rough: 0.5 }))
      return { j, s }
    })
    return (p) => {
      swim(r, p, 7, 0.4, 0.7)
      jaw(p)
      const wide = p.run || p.dash ? 0.9 : p.bite > 0.1 ? -0.25 : 0.05
      for (const { j, s } of wings) {
        j.rotation.y += (-s * wide - j.rotation.y) * Math.min(1, p.dt * 6)
        j.rotation.z = s * (Math.sin(p.t * 1.7 + s * 0.4) * 0.16 - 0.1) - p.turn * 0.3
        j.rotation.x = Math.sin(p.t * 1.1 + s) * 0.08
      }
    }
  },
  seal: (r) => sealRig(r, false),
  monkSeal: (r) => sealRig(r, true),
  dolphin(r) {
    const back = 0x3d5570
    const form = new Form([
      [-0.5, 0.002, 0.003, 0.003, -0.03],
      [-0.493, 0.014, 0.011, 0.012, -0.03],
      [-0.455, 0.02, 0.014, 0.018, -0.028],
      [-0.425, 0.028, 0.02, 0.025, -0.024],
      [-0.395, 0.046, 0.054, 0.042, -0.014],
      [-0.345, 0.068, 0.086, 0.064, -0.005],
      [-0.25, 0.091, 0.103, 0.093],
      [-0.1, 0.101, 0.109, 0.109],
      [0.06, 0.09, 0.101, 0.096],
      [0.22, 0.051, 0.064, 0.058, 0.002],
      [0.36, 0.019, 0.036, 0.03, 0.004],
      [0.45, 0.008, 0.012, 0.011, 0.006],
      [0.475, 0.003, 0.005, 0.005, 0.006],
    ])
    const coat: Coat = (s, v) => {
      // A dark cape, a paler flank that sweeps up behind the fin and a white belly.
      const cape = 0.42 - 0.3 * Math.exp(-(((v - 0.45) / 0.12) ** 2)) + (v > 0.6 ? (v - 0.6) * 1.1 : 0),
        line = -0.25 + 0.16 * Math.sin(v * 7)
      const c = blend(0x8fabc1, back, soft((cape - s) * 6))
      return blend(c, 0xf3f3ef, soft((s - line) * 5))
    }
    r.wave = { k: 3.7, a: 0.018, b: -0.085, c: 0.172, up: true }
    const jaw = mouthed(
      r,
      form,
      coat,
      { from: -0.499, to: -0.37, lip: -0.12, front: -0.05, flesh: 0xd58d92, high: 0.3, low: 0.3, teeth: { n: 38, size: [0.0042, 0.0075, 0.0042], lower: 1 } },
      { rough: 0.2, detail: 'hide' },
      {
        rows: 66,
        sides: 28,
        open: 0.55,
        rest: 0.03,
        extra(f) {
          eyes(f, form, -0.347, 1.55, 0.0098, 0x2b2320, 0x2c3c4e)
          // The line from eye to beak.
          crease(f, form, [[-0.36, 1.5], [-0.392, 1.38], [-0.418, 1.3]], 0x31465b, 0.003)
          f.add('disc', 0x1c2936, [0, form.point(-0.3, 0)[1] - 0.001, -0.3], [0.02, 0.005, 0.014])
          f.shape(fin([[0, -0.075, 0.075, 0.026], [0.045, -0.038, 0.062, 0.019], [0.095, 0.018, 0.066, 0.011], [0.13, 0.078, 0.092, 0.002]], back), [0, 0.098, 0.02])
          f.pair(
            () => fin([[0, -0.03, 0.035, 0.018], [0.055, -0.012, 0.036, 0.013], [0.115, 0.035, 0.058, 0.007], [0.15, 0.074, 0.083, 0.002]], back),
            [-0.004, 0.006, 0.45],
            [0, 0, -Math.PI / 2],
          )
        },
      },
    )
    const fins = flippers(r, [0.082, -0.05, -0.19], fin([[0, -0.036, 0.04, 0.024], [0.06, -0.018, 0.045, 0.017], [0.115, 0.022, 0.06, 0.01], [0.15, 0.06, 0.076, 0.003]], back), 0.55)
    return (p) => {
      swim(r, p, 9, 0.3, 0.6)
      jaw(p)
      fins(p)
    }
  },
  shark(r) {
    const back = 0x3a4c5c
    const form = new Form([
      [-0.5, 0.002, 0.003, 0.003, 0.024],
      [-0.492, 0.019, 0.014, 0.012, 0.022],
      [-0.465, 0.043, 0.03, 0.028, 0.018],
      [-0.42, 0.069, 0.052, 0.052, 0.012],
      [-0.355, 0.091, 0.078, 0.077, 0.006],
      [-0.26, 0.11, 0.103, 0.1],
      [-0.13, 0.122, 0.12, 0.117],
      [0.01, 0.11, 0.113, 0.105],
      [0.15, 0.076, 0.082, 0.073],
      [0.27, 0.041, 0.047, 0.04, 0.003],
      [0.355, 0.024, 0.025, 0.022, 0.006],
      [0.405, 0.014, 0.022, 0.018, 0.009],
      [0.42, 0.004, 0.014, 0.012, 0.01],
    ])
    const coat: Coat = (s, v) => {
      const edge = -0.16 + Math.sin(v * 31) * 0.045 + Math.sin(v * 83) * 0.02 + (v < 0.16 ? (0.16 - v) * 1.4 : 0)
      return blend(blend(0x73899a, back, (s + 0.15) * 1.15), 0xf1f2ef, soft((s - edge) * 14))
    }
    r.wave = { k: 6.1, a: 0.02, b: -0.07, c: 0.16 }
    const jaw = mouthed(
      r,
      form,
      coat,
      {
        from: -0.44,
        to: -0.322,
        lip: -0.22,
        front: -1,
        round: 0.42,
        flesh: 0xb04a50,
        high: 0.55,
        low: 0.4,
        teeth: { n: 24, size: [0.0135, 0.021, 0.004], lower: 0.78, color: 0xffffff },
      },
      { rough: 0.34, detail: 'hide' },
      {
        rows: 76,
        sides: 32,
        open: 0.74,
        rest: 0.07,
        extra(f) {
          eyes(f, form, -0.405, 1.26, 0.0108, 0x10141a, 0x1b242c)
          nostrils(f, form, -0.458, 2.0, 0.013, 0x1d262e)
          for (let i = 0; i < 5; i++) {
            const z = -0.262 + i * 0.0185
            crease(f, form, [[z + 0.006, 0.98], [z - 0.002, 1.3], [z, 1.65], [z + 0.008, 2.0 - i * 0.05]], 0x1b252e, 0.0034, 0.002)
          }
          f.shape(fin([[0, -0.085, 0.07, 0.03], [0.06, -0.046, 0.062, 0.021], [0.115, 0.012, 0.072, 0.012], [0.158, 0.074, 0.095, 0.002]], (_, u) => blend(back, 0x2a3843, u)), [0, 0.106, -0.05])
          f.shape(fin([[0, -0.022, 0.024, 0.01], [0.024, 0, 0.032, 0.005], [0.036, 0.024, 0.036, 0.001]], back), [0, 0.045, 0.255])
          f.shape(fin([[0, -0.022, 0.024, 0.01], [0.024, 0.004, 0.034, 0.005], [0.036, 0.026, 0.038, 0.001]], 0xb7c4cc), [0, -0.033, 0.275], [1, -1, 1])
          f.shape(
            fin([[-0.135, 0.085, 0.1, 0.002], [-0.07, 0.022, 0.066, 0.011], [0, -0.034, 0.03, 0.024], [0.09, 0.03, 0.07, 0.013], [0.165, 0.098, 0.12, 0.006], [0.185, 0.118, 0.126, 0.002]], (_, u) =>
              blend(back, 0x26333d, Math.abs(u - 0.45) * 1.6),
            22),
            [0, 0.012, 0.4],
          )
          both((s) => {
            // Keels, claspers' fins and the pale pelvic pair.
            f.shape(fin([[0, -0.05, 0.05, 0.012], [0.014, -0.005, 0.045, 0.002]], back, 5, 6), [s * 0.02, 0.006, 0.36], [1, 1, 1], [0, 0, (-s * Math.PI) / 2])
            f.shape(fin([[0, -0.03, 0.03, 0.014], [0.045, 0, 0.038, 0.008], [0.072, 0.03, 0.045, 0.002]], 0xc5d0d5), [s * 0.04, -0.062, 0.13], [1, 1, 1], [0, 0, -s * 2.25])
          })
        },
      },
    )
    const fins = flippers(r, [0.1, -0.052, -0.145], fin([[0, -0.056, 0.045, 0.024], [0.085, -0.014, 0.046, 0.017], [0.16, 0.046, 0.072, 0.009], [0.205, 0.09, 0.104, 0.002]], (_, u) => blend(0x506574, 0x26333d, u * u)), 0.26, 0.03)
    return (p) => {
      swim(r, p, 7.6, 0.45, 0.35)
      jaw(p)
      fins(p)
    }
  },
  orca(r) {
    const black = 0x0e1219
    const form = new Form([
      [-0.5, 0.002, 0.004, 0.004, -0.014],
      [-0.492, 0.034, 0.026, 0.026, -0.013],
      [-0.462, 0.056, 0.046, 0.045, -0.009],
      [-0.41, 0.078, 0.073, 0.067, -0.004],
      [-0.33, 0.101, 0.102, 0.093],
      [-0.2, 0.123, 0.127, 0.121],
      [-0.03, 0.128, 0.134, 0.13],
      [0.13, 0.098, 0.109, 0.1],
      [0.27, 0.051, 0.068, 0.058, 0.002],
      [0.38, 0.021, 0.035, 0.03, 0.004],
      [0.445, 0.008, 0.013, 0.012, 0.006],
      [0.47, 0.003, 0.006, 0.006, 0.006],
    ])
    const coat: Coat = (s, v, a) => {
      const side = Math.abs(Math.sin(a)),
        edge = (d: number) => clamp(0.5 - d * 9, 0, 1)
      // Eye patch, chin, belly and flank blaze. Each returns how far inside the shape a point lies.
      const eye = edge((((v - 0.175 - (s - 0.3) * 0.05) / 0.044) ** 2 + ((s - 0.3) / 0.15) ** 2 - 1) * 0.12),
        chin = Math.min(edge((s + 0.22) * 0.5), edge((v - 0.3) * 1.4)),
        belly = Math.min(edge((s + 0.72) * 0.5), edge((v - 0.7) * 1.4)),
        flank = Math.min(edge((s - (v - 0.5) * 3.2 + 0.72) * 0.4), edge((v - 0.7) * 1.4), edge((0.49 - v) * 1.4), edge((0.25 - side) * 0.5)),
        saddle = clamp(1.25 - ((v - 0.56) / 0.07) ** 2 - ((1 - s) / 0.42) ** 2, 0, 1) * 0.22
      return blend(blend(black, 0x1f2733, (s + 1) * 0.5), 0xffffff, Math.max(eye, chin, belly, flank, saddle))
    }
    r.wave = { k: 3.5, a: 0.015, b: -0.07, c: 0.145, up: true }
    const jaw = mouthed(
      r,
      form,
      coat,
      { from: -0.499, to: -0.36, lip: -0.3, front: -0.05, flesh: 0xc8666d, high: 0.42, low: 0.4, teeth: { n: 24, size: [0.0115, 0.0195, 0.0115], lower: 1, color: 0xfffbec } },
      { rough: 0.18, detail: 'hide' },
      {
        rows: 120,
        sides: 52,
        open: 0.66,
        rest: 0.02,
        extra(f) {
          eyes(f, form, -0.368, 1.48, 0.0068, 0x2b2320, 0x05070a)
          f.add('disc', 0x05070a, [0, form.point(-0.285, 0)[1] - 0.001, -0.285], [0.026, 0.006, 0.018])
          f.shape(fin([[0, -0.075, 0.072, 0.034], [0.085, -0.04, 0.056, 0.026], [0.17, 0.004, 0.05, 0.015], [0.24, 0.046, 0.06, 0.002]], black), [0, 0.122, -0.03])
          f.pair(
            () => fin([[0, -0.042, 0.042, 0.022], [0.075, -0.018, 0.044, 0.016], [0.14, 0.034, 0.062, 0.008], [0.178, 0.076, 0.086, 0.002]], (_, u) => blend(black, 0x1d2430, u)),
            [-0.004, 0.006, 0.445],
            [0, 0, -Math.PI / 2],
          )
        },
      },
    )
    const fins = flippers(r, [0.1, -0.06, -0.18], fin([[0, -0.042, 0.05, 0.028], [0.07, -0.058, 0.07, 0.024], [0.14, -0.034, 0.07, 0.015], [0.185, 0.012, 0.04, 0.003]], black), 0.45)
    return (p) => {
      swim(r, p, 6.6, 0.32, 0.5)
      jaw(p)
      fins(p)
    }
  },
  whaleShark(r) {
    const slate = 0x234356,
      pearl = 0xd1e6dc
    const form = new Form([
      [-0.5, 0.002, 0.002, 0.002, 0.004],
      [-0.498, 0.066, 0.016, 0.014, 0.004],
      [-0.478, 0.097, 0.034, 0.032, 0.003],
      [-0.42, 0.113, 0.058, 0.055],
      [-0.33, 0.12, 0.082, 0.078],
      [-0.2, 0.121, 0.104, 0.1],
      [-0.05, 0.109, 0.108, 0.097],
      [0.1, 0.083, 0.084, 0.071],
      [0.23, 0.051, 0.05, 0.044],
      [0.33, 0.027, 0.028, 0.024],
      [0.392, 0.016, 0.02, 0.018],
      [0.41, 0.003, 0.008, 0.008],
    ])
    // Staggered rows of pale spots and faint transverse bars on the back.
    const coat: Coat = (s, v, a) => {
      if (s < -0.3) return pearl
      const row = (a * 24) / Math.PI,
        spot = (row - Math.round(row)) ** 2 + Math.sin(v * 17 * Math.PI + Math.round(row) * 1.57) ** 2 * 0.13,
        base = blend(pearl, blend(0x4f7a8b, slate, s + 0.1), (s + 0.3) * 6)
      if (spot < (v < 0.2 ? 0.026 : 0.041) && v < 0.88) return 0xd8f2eb
      return Math.abs(Math.sin(v * 42)) < 0.16 ? blend(base, pearl, 0.25) : base
    }
    r.wave = { k: 5.4, a: 0.012, b: -0.05, c: 0.14 }
    const m: Mouth = { from: -0.4985, to: -0.415, lip: -0.12, front: -0.05, flesh: 0x8d5f70, high: 0.6, low: 0.62, wide: 0.99, tongue: false }
    const jaw = mouthed(r, form, coat, m, { rough: 0.42, detail: 'hide' }, {
      rows: 104,
      sides: 62,
      open: 0.62,
      rest: 0.05,
      extra(f) {
        eyes(f, form, -0.44, 1.5, 0.0072, 0x98a9ab, 0x2a4352)
        for (let i = 0; i < 5; i++) {
          const z = -0.315 + i * 0.021
          crease(f, form, [[z + 0.005, 0.95], [z - 0.004, 1.35], [z, 1.75], [z + 0.008, 2.1]], 0x142b3a, 0.0038, 0.002)
        }
        // Raised ridges along the flanks.
        for (const a of [0.62, 1.02]) crease(f, form, [[-0.2, a], [-0.05, a], [0.1, a * 1.02], [0.22, a * 1.1], [0.33, 1.4]], 0x7fa3aa, 0.0052, 0.002, 1)
        f.shape(fin([[0, -0.08, 0.06, 0.032], [0.05, -0.045, 0.05, 0.022], [0.11, 0.012, 0.064, 0.011], [0.142, 0.06, 0.08, 0.003]], (s, u) => coat(0.6, u * 0.5, s)), [0, 0.094, 0.04])
        f.shape(fin([[0, -0.023, 0.026, 0.014], [0.036, 0.02, 0.034, 0.003]], slate), [0, 0.038, 0.245])
        f.shape(fin([[-0.11, 0.07, 0.09, 0.003], [-0.055, 0.02, 0.062, 0.012], [0, -0.028, 0.04, 0.024], [0.09, 0.03, 0.074, 0.013], [0.172, 0.104, 0.122, 0.002]], slate, 26, 14), [0, 0.006, 0.39])
      },
    })
    const fins = flippers(r, [0.1, -0.046, -0.19], fin([[0, -0.052, 0.06, 0.026], [0.1, -0.02, 0.066, 0.019], [0.19, 0.034, 0.084, 0.011], [0.24, 0.086, 0.106, 0.003]], (s, u) => coat(0.5, u * 0.55, s), 25, 16), 0.3, 0.04)
    let open = 0
    return (p) => {
      open += (p.bite - open) * Math.min(1, p.dt * 5)
      swim(r, p, 5, 0.55, 0.25)
      jaw({ ...p, bite: open })
      fins(p)
    }
  },
  whale(r) {
    const back = 0x2a3d51
    const form = new Form([
      [-0.5, 0.002, 0.004, 0.004, -0.01],
      [-0.493, 0.03, 0.014, 0.018, -0.01],
      [-0.455, 0.055, 0.028, 0.045, -0.008],
      [-0.385, 0.081, 0.05, 0.075, -0.004],
      [-0.29, 0.104, 0.078, 0.102],
      [-0.17, 0.12, 0.104, 0.122],
      [-0.02, 0.122, 0.116, 0.121],
      [0.13, 0.094, 0.099, 0.092],
      [0.27, 0.05, 0.063, 0.053, 0.003],
      [0.38, 0.021, 0.034, 0.03, 0.006],
      [0.44, 0.008, 0.013, 0.012, 0.008],
      [0.465, 0.003, 0.006, 0.006, 0.008],
    ])
    const coat: Coat = (s, v, a) => {
      // Throat grooves run from the chin to the navel.
      if (s < -0.18 && v < 0.57) {
        const groove = Math.sin(a * 58)
        return blend(groove > 0 ? 0xd9dedd : 0x6f7f8c, 0x465a6c, soft((-0.34 - s) * 7))
      }
      const mottle = speck(v, a, 1.3) > 0.55 ? 0.22 : 0
      return blend(blend(0x52708a, back, (s + 0.3) * 0.9), 0xa9c0cf, mottle)
    }
    r.wave = { k: 3.1, a: 0.01, b: -0.05, c: 0.115, up: true }
    const jaw = mouthed(
      r,
      form,
      coat,
      {
        from: -0.499,
        to: -0.285,
        lip: -0.05,
        front: 0.1,
        flesh: 0xa8676f,
        high: 0.55,
        low: 0.72,
        wide: 1.03,
        // Plates of baleen in place of upper teeth.
        teeth: { n: 74, size: [0.0016, 0.034, 0.013], lower: 0, color: 0x8d8265, plate: true },
      },
      { rough: 0.38, detail: 'hide' },
      {
        rows: 78,
        sides: 76,
        open: 0.72,
        extra(f) {
          eyes(f, form, -0.272, 1.66, 0.0052, 0x2b2320, 0x1b2733)
          for (let i = 0; i < 16; i++) {
            const z = -0.475 + (i % 8) * 0.024,
              [x, y] = form.point(z, i < 8 ? 0.12 : 0.9)
            both((s) => f.add('bead', 0x41566a, [x * s, y, z], [0.0085, 0.0075, 0.0095]))
          }
          const top = form.point(-0.25, 0)[1]
          f.add('ball', 0x33475b, [0, top, -0.25], [0.034, 0.018, 0.05])
          both((s) => f.add('ball', 0x0c131a, [s * 0.007, top + 0.008, -0.252], [0.006, 0.004, 0.02]))
          f.shape(fin([[0, -0.045, 0.045, 0.02], [0.026, -0.01, 0.042, 0.012], [0.045, 0.03, 0.052, 0.002]], back), [0, 0.088, 0.14])
          // Knuckles down the tail stock.
          for (let i = 0; i < 5; i++) {
            const z = 0.22 + i * 0.038
            f.add('bead', back, [0, form.point(z, 0)[1] - 0.002, z], [0.01, 0.01, 0.024])
          }
          f.pair(
            () =>
              fin([[0, -0.045, 0.045, 0.02], [0.07, -0.03, 0.05, 0.016], [0.15, 0.018, 0.07, 0.009], [0.205, 0.068, 0.082, 0.002]], (s, u) =>
                s > 0.55 && Math.sin(u * 60) > -0.3 ? 0x61798c : back,
              ),
            [-0.004, 0.008, 0.435],
            [0, 0, -Math.PI / 2],
          )
        },
      },
    )
    const fins = flippers(
      r,
      [0.108, -0.065, -0.17],
      fin([[0, -0.036, 0.04, 0.026], [0.1, -0.034, 0.045, 0.02], [0.2, -0.008, 0.05, 0.013], [0.28, 0.036, 0.062, 0.003]], (s, u) =>
        (s < -0.5 && Math.sin(u * 46) > 0.1) || u > 0.82 ? 0xdfe6e8 : blend(0x3a5269, 0x9fb3c0, u * 0.5), 26),
      0.42,
      0.1,
    )
    let open = 0
    return (p) => {
      open += (p.bite - open) * Math.min(1, p.dt * 3)
      swim(r, p, 3.4, 0.45, 0.45)
      if (p.dash) r.flex.bend.y = 1.7
      jaw({ ...p, bite: open })
      fins(p)
    }
  },
}
